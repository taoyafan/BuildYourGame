"""Build and check studio Xiaohongshu packages driven by per-game xhs.config.json."""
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
SOURCE = 'thirdAgent'
RULES = {
    'apiCloudStore': r'\b(?:getRankList|getMyRank|submitScore)\b',
    'photos': r'\b(?:saveImageToPhotosAlbum|saveVideoToPhotosAlbum|saveMediaToPhotosAlbum)\b|saveToAlbum\s*:\s*(?:true|!0)',
    'location': r'\bgetLocation\b',
}


def resolve_skills():
    env = os.environ.get('XHS_SKILLS')
    if env:
        return Path(env)
    for candidate in [Path.home()/'.copilot/skills', Path.home()/'.workbuddy/skills']:
        if (candidate/'minitool-zip-builder').is_dir():
            return candidate
    return Path.home()/'.copilot/skills'


SKILLS = resolve_skills()


def discover_projects():
    projects = {}
    for cfg in sorted((ROOT/'games').rglob('xhs.config.json')):
        if any(p in cfg.parts for p in ('node_modules', 'dist', 'workspace', 'releases')):
            continue
        rel = cfg.parent.relative_to(ROOT/'games').as_posix()
        projects[rel] = cfg
    return projects


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def save(path, data):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    tmp.replace(path)


def load_config(project):
    cfg_path = ROOT/'games'/project/'xhs.config.json'
    require(cfg_path.is_file(), f'缺少配置文件：{cfg_path}')
    return read(cfg_path)


def permissions(js, expected):
    found = {code for code, pattern in RULES.items() if re.search(pattern, js)}
    require(not re.search(r'\b(?:getUserMedia|chooseMedia|chooseImage|createCameraContext)\b', js),
            '检测到媒体采集，请人工核实相机、相册与麦克风权限并更新规则')
    require(found == expected, f'xhs.config.json 声明权限 {sorted(expected)} 与代码实际扫描权限 {sorted(found)} 不符，请更新配置或核查代码')
    return sorted(found)


def audit_package(folder, package):
    scripts = SKILLS/'minitool-zip-builder/scripts'
    py_audit = scripts/'audit_artifact.py'
    js_audit = scripts/'audit_artifact.mjs'
    if py_audit.is_file():
        subprocess.run([sys.executable, py_audit, package], check=True)
    elif js_audit.is_file():
        subprocess.run(['node', js_audit, folder], check=True)
    else:
        raise ValueError(f'未找到审计脚本（已查 {scripts}），请通过 XHS_SKILLS 指定技能目录')


def build(project, release=False):
    mode = 'release' if release else 'dev'
    cfg = load_config(project)
    profile = cfg[mode]
    game = ROOT/'games'/project
    version = (game/'VERSION').read_text(encoding='utf-8-sig').strip()
    require(re.fullmatch(r'(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}', version), '版本号错误')
    cwd = (game/profile.get('cwd', '.')).resolve()
    subprocess.run(profile['build'], cwd=cwd, check=True)
    folder = game/profile['dir']
    files = list(profile['files'])
    html = (folder/'index.html').read_text(encoding='utf-8')
    require(f'content="{version}"' in html, '包内版本与 VERSION 不同')
    require(not re.search(r'<script\b(?![^>]*\bsrc\s*=)', html, re.I), '禁止内联脚本')
    if profile.get('checkBuildMode'):
        require(f'name="build-mode" content="{mode}"' in html, '构建模式不符')
    js_texts = [(folder/f).read_text(encoding='utf-8') for f in files if f.endswith('.js')]
    js = '\n'.join(js_texts)
    for token in profile.get('jsMustContain', []):
        require(token in js, f'{mode} 包缺少预期标识：{token}')
    for token in profile.get('jsMustNotContain', []):
        require(token not in js, f'{mode} 包不应包含标识：{token}')
    expected = set(profile.get('authorizations', cfg.get('authorizations', [])))
    codes = permissions(js, expected)
    if cfg.get('highConsumption'):
        save(folder/'mini_tool.json', {'is_high_consumption_scene': True})
        if 'mini_tool.json' not in files:
            files.append('mini_tool.json')
    slug = project.replace('/', '-') + '-xhs-' + version + '-' + mode
    out = game/'workspace/xhs'
    out.mkdir(exist_ok=True, parents=True)
    package = out/(slug+'.zip')
    with ZipFile(package, 'w') as z:
        for filename in files:
            z.writestr(ZipInfo(filename), (folder/filename).read_bytes(), compress_type=ZIP_DEFLATED)
    audit_package(folder, package)
    raw = package.read_bytes()
    require(len(raw) <= 10*1024**2, '包体过大')
    digest = hashlib.sha256(raw).hexdigest()
    result = dict(
        appName=cfg['appName'], version=version, mode=mode, authorizations=codes,
        advancedAbilities=sorted(profile.get('advancedAbilities', cfg.get('advancedAbilities', []))),
        sha256=digest, md5=hashlib.md5(raw).hexdigest()
    )
    save(out/('check-release.json' if release else 'check.json'), result)
    print(package, cfg['appName'], version, mode, '权限', codes, '高消耗=' + str(bool(cfg.get('highConsumption'))), digest)
    return package, result, cfg


def make_submit(info, cfg, preview_data, cover_file_id, out_path):
    require(info['mode'] == 'release', '禁止使用测试包生成送审配置')
    require(preview_data.get('md5') == info['md5'], 'preview.json 的 md5 与当前 release 包不一致，请重新预览')
    require(preview_data.get('pkgFileId') and preview_data.get('iconFileId'), 'preview.json 缺少 pkgFileId 或 iconFileId')
    draft = {
        'appName': cfg['appName'],
        'slogan': cfg['slogan'],
        'iconFileId': preview_data['iconFileId'],
        'coverFileId': cover_file_id,
        'version': info['version'],
        'pkgFileId': preview_data['pkgFileId'],
        'md5': info['md5'],
        'categories': cfg['categories'],
        'authorizations': info['authorizations'],
    }
    if cfg.get('appId'):
        draft['appId'] = cfg['appId']
    if info['advancedAbilities']:
        draft['advancedAbilities'] = info['advancedAbilities']
    save(out_path, draft)
    print('已生成送审配置：', out_path, '权限：', draft['authorizations'])
    return draft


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
    # Store 版 Python 会虚拟化 AppData\Local 导致 node 子进程 ENOENT，改存用户主目录下独立目录
    session = Path.home()/'.redapp-cli'/package.stem/datetime.now().strftime('%Y%m%d-%H%M%S')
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
    projects = discover_projects()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project', choices=sorted(projects))
    commands = parser.add_subparsers(dest='action', required=True)
    check = commands.add_parser('check', help='仅本地构建、审计并强制比对 xhs.config.json 权限')
    scan = commands.add_parser('preview', help='上传并生成二维码')
    scan.add_argument('--icon-file-id')
    for action in [check, scan]:
        action.add_argument('--release', action='store_true', help='构建送审候选包')
    mk = commands.add_parser('make-submit', help='由 xhs.config.json 与 preview.json 自动生成 submit.json')
    mk.add_argument('preview', type=Path)
    mk.add_argument('--cover-file-id', required=True)
    mk.add_argument('--out', type=Path, required=True)
    submit = commands.add_parser('check-submit', help='只核对送审参数，不提交')
    submit.add_argument('draft', type=Path)
    submit.add_argument('preview', type=Path)
    args = parser.parse_args()
    release = args.action in ('check-submit', 'make-submit') or args.release
    cfg_peek = load_config(args.project)
    if cfg_peek.get('requireReleaseForIcon') and args.action == 'preview' and args.icon_file_id:
        require(release, '带送审图标预览请明确使用 --release')
    package, info, cfg = build(args.project, release)
    if args.action == 'preview':
        preview(package, info, args.icon_file_id)
    if args.action == 'make-submit':
        make_submit(info, cfg, read(args.preview), args.cover_file_id, args.out)
    if args.action == 'check-submit':
        compare(info, read(args.draft), read(args.preview))


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    try:
        main()
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
