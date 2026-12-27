"""Build and check studio packages. Only the preview subcommand writes to redapp."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from datetime import datetime
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
SKILLS = Path(os.environ.get('XHS_SKILLS', Path.home()/'.workbuddy/skills'))
SOURCE = 'thirdAgent'
# Explicit expectations catch a missing adapter as well as a missing permission.
PROJECTS = {
    'tide-ink': ('鱼群来信', set()),
    'wing-flight/classic': ('我要飞着下班', {'apiCloudStore'}),
    'wing-flight/lite': ('老板，我先飞了（单手版）', {'apiCloudStore'}),
}
RULES = {
    'apiCloudStore': r'\b(?:getRankList|getMyRank|submitScore)\b',
    'photos': r'\b(?:saveImageToPhotosAlbum|saveMediaToPhotosAlbum)\b|saveToAlbum\s*:\s*(?:true|!0)',
    'location': r'\bgetLocation\b',
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def save(path, data):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    tmp.replace(path)


def permissions(js, expected):
    found = {code for code, pattern in RULES.items() if re.search(pattern, js)}
    require(not re.search(r'\b(?:getUserMedia|chooseMedia|chooseImage|createCameraContext)\b', js),
            '检测到媒体采集，请人工核实相机、相册与麦克风权限并更新规则')
    require(found == expected, f'项目权限 {sorted(expected)} 与实际包 {sorted(found)} 不符，请复核')
    return sorted(found)


def build(project, release=False):
    mode = 'release' if release else 'dev'
    name, expected = PROJECTS[project]
    game = ROOT/'games'/project
    version = (game/'VERSION').read_text(encoding='utf-8-sig').strip()
    require(re.fullmatch(r'(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}', version), '版本号错误')
    if project == 'tide-ink':
        subprocess.run(['node', 'build.mjs', mode], cwd=game, check=True)
        folder = game/('dist/release/pkg' if release else 'dist/pkg')
        files = ['index.html', 'ocean.js', 'reef.webp', 'glass.webp']
    else:
        subprocess.run(['node', 'shared/tools/build.mjs', '--edition='+game.name,
                        '--platform=xiaohongshu'], cwd=game.parent, check=True)
        folder = game/'dist/pkg'
        files = ['index.html', 'app.js', 'ui.css']
    html = (folder/'index.html').read_text(encoding='utf-8')
    require(f'content="{version}"' in html, '包内版本与 VERSION 不同')
    require(not re.search(r'<script\b(?![^>]*\bsrc\s*=)', html, re.I), '禁止内联脚本')
    js = (folder/files[1]).read_text(encoding='utf-8')
    if project == 'tide-ink':
        require(f'name="build-mode" content="{mode}"' in html, '构建模式不符')
        require(('getFollowStatus' in js) == release, '关注校验与构建模式不符')
    codes = permissions(js, expected)
    # Current projects use cached offscreen fish sprites or Three.js respectively.
    scripts = SKILLS/'minitool-zip-builder/scripts'
    subprocess.run(['node', scripts/'write_manifest.mjs', folder, 'true'], check=True)
    require(read(folder/'mini_tool.json') == {'is_high_consumption_scene': True}, '能力标记错误')
    files.append('mini_tool.json')
    slug = project.replace('/', '-') + '-xhs-' + version + '-' + mode
    out = game/'workspace/xhs'
    out.mkdir(exist_ok=True, parents=True)
    package = out/(slug+'.zip')
    with ZipFile(package, 'w') as z:
        for filename in files:
            z.writestr(ZipInfo(filename), (folder/filename).read_bytes(), compress_type=ZIP_DEFLATED)
    subprocess.run([sys.executable, scripts/'audit_artifact.py', package], check=True)
    raw = package.read_bytes()
    require(len(raw) <= 10*1024**2, '包体过大')
    digest = hashlib.sha256(raw).hexdigest()
    result = dict(appName=name, version=version, mode=mode, authorizations=codes,
                  sha256=digest, md5=hashlib.md5(raw).hexdigest())
    save(out/('check-release.json' if release else 'check.json'), result)
    print(package, name, version, mode, '权限', codes, '高消耗，Android 默认 13+', digest)
    return package, result


def compare(info, draft, preview):
    require(info['mode'] == 'release', '禁止使用测试包送审')
    codes = draft.get('authorizations')
    require(isinstance(codes, list) and sorted(codes) == info['authorizations'],
            '送审权限必须为 '+str(info['authorizations']))
    for key in ['md5', 'version', 'appName']:
        require(draft.get(key) == info[key] == preview.get(key), '包与预览、送审不一致：'+key)
    for key in ['pkgFileId', 'iconFileId']:
        require(draft.get(key) and draft[key] == preview.get(key),
                '预览与送审不一致或缺失：'+key+'，请用送审素材重新预览')
    print('包、预览参数与送审权限一致。仍需核对账号、目标和用户扫码验收。')


def cli(*args):
    # Use the npm-installed entry point without shell interpolation on Windows.
    program = shutil.which('redapp.cmd' if os.name == 'nt' else 'redapp')
    require(program, '未找到 redapp')
    command = [program]
    if os.name == 'nt':
        command = ['node', Path(program).parent/'node_modules/redskillhub-upload/cli/redapp/index.mjs']
    result = None
    with subprocess.Popen([*command, *args, '--agent'], stdout=subprocess.PIPE,
                          text=True, encoding='utf-8') as proc:
        for line in proc.stdout:
            if line.startswith('PROMPT:'):
                print(line.strip(), flush=True)
            if line.startswith('RESULT_JSON:'):
                result = json.loads(line.split(':', 1)[1])
    require(result and result.get('status') in ('ok', 'dry_run') and not proc.returncode,
            str((result or {}).get('message', '回执未知，请先核实远端状态，勿重复上传')))
    return result


def preview(package, info, icon):
    skill = SKILLS/'redapp-cli'
    gate = subprocess.run(['node', 'scripts/ensure-cli.mjs'], cwd=skill, check=True,
                          capture_output=True, text=True, encoding='utf-8')
    status = next((json.loads(x.split(':', 1)[1]) for x in gate.stdout.splitlines()
                   if x.startswith('CLI_VERSION_JSON:')), {})
    require(status.get('env') == 'prod' and status.get('tag') and status.get('version')
            and status.get('status') in ('current','installed','updated'), 'CLI 版本检查失败')
    cli('whoami')
    config = cli('config','--source',SOURCE)['data']
    require(set(info['authorizations']) <= {a['code'] for a in config['authorizations']},
            '当前平台未提供所需权限')
    home = Path(os.environ.get('LOCALAPPDATA', Path.home()/'.local/state'))
    session = home/'redapp-cli'/package.stem/datetime.now().strftime('%Y%m%d-%H%M%S')
    session.mkdir(parents=True)
    print('预览记录', session, flush=True)
    # Freeze the inspected bytes outside the build directory.
    frozen = session/package.name
    shutil.copyfile(package, frozen)
    package = frozen
    upload = ['upload','--file',package,'--type','pkg']
    plan = cli(*upload,'--dry-run')['plan']
    require(plan['environment']=='prod' and plan['apiBase']=='https://edith.xiaohongshu.com'
            and plan['account'] and plan['command']=='upload'
            and plan['payload']['sha256']==info['sha256'], '上传计划不匹配')
    save(session/'session.json', dict(info, source=SOURCE, env='prod', cli=status['version']))
    receipt = cli(*upload,'--confirm',plan['planHash'])['data']
    require(receipt['md5']==info['md5'] and receipt['fileId'], '上传回执不匹配')
    body = {k:info[k] for k in ['appName','version','md5']}
    body['pkgFileId'] = receipt['fileId']
    if icon:
        body['iconFileId'] = icon
    save(session/'preview.json', body)
    args = ['preview','--source',SOURCE,'--file',session/'preview.json']
    qr = session/'preview.png'
    check = cli(*args,'--dry-run')['plan']
    require(check['command']=='preview' and check['payload']['source']==SOURCE
            and all(check[key]==plan[key] for key in ['account','environment','apiBase'])
            and all(check['payload'].get(k)==v for k,v in body.items()), '预览计划不匹配')
    data = cli(*args,'--confirm',check['planHash'],'--qr-out',qr)['data']
    save(session/'receipt.json', {k:data.get(k) for k in ['previewUrl','qrCodePath','qrError']})
    print(data['previewUrl'], qr if qr.is_file() else '二维码未写入，请用已有链接补生成')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project', choices=PROJECTS)
    commands = parser.add_subparsers(dest='action', required=True)
    check = commands.add_parser('check', help='仅本地构建、审计和识别权限')
    scan = commands.add_parser('preview', help='上传并生成二维码')
    scan.add_argument('--icon-file-id')
    for action in [check, scan]:
        action.add_argument('--release', action='store_true', help='构建送审候选包，鱼群来信启用关注检查')
    submit = commands.add_parser('check-submit', help='只核对送审参数，不提交')
    submit.add_argument('draft', type=Path)
    submit.add_argument('preview', type=Path)
    args = parser.parse_args()
    release = args.action == 'check-submit' or args.release
    if args.project == 'tide-ink' and args.action == 'preview' and args.icon_file_id:
        require(release, '带送审图标预览请明确使用 --release')
    package, info = build(args.project, release)
    if args.action == 'preview':
        preview(package, info, args.icon_file_id)
    if args.action == 'check-submit':
        compare(info, read(args.draft), read(args.preview))


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    try:
        main()
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
