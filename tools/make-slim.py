#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""生成给云端 agent 的「瘦身源码包」：faye-portfolio-slim.zip（每次覆盖式重建）
排除：.git / node_modules / deploy / singlefile / work/YouTube_Frames_Cut_All / assets/projects
      （后两者的图线上走 CDN，本地调试由页面自动回退，不影响阅读与改代码）
"""
import os, shutil, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STAGE = os.path.join(ROOT, '.tmp-slim')
OUT = os.path.join(ROOT, 'faye-portfolio-slim.zip')

KEEP_ROOT = ['package.json', 'package-lock.json', 'build.js', 'serve.js',
             'index.html', '_redirects', 'favicon.ico']
KEEP_DIRS = ['tools', 'components', 'src']          # 整目录（含 raw-*.html 设计稿：build.js 的构建输入）
KEEP_WORK = ['index.html', 'styles.css', 'layout.js', 'app.js', 'data']

README = """faye-portfolio 瘦身源码包（slim）
=====================================
用途：给云端 agent 阅读/修改代码（主仓库 https://github.com/lerbear/faye-portfolio）

未包含的内容（有意精简）：
- node_modules/     → 回到环境后 `npm install` 装回
- work/YouTube_Frames_Cut_All/（视频分镜帧，1790 张）
- work/assets/（PDF / 预览图 / OG 图）
- assets/projects/（案例大图）
  → 以上资源线上均由素材站 CDN（cdn.assets.new.tg）提供；本地打开时页面会自动回退 CDN，联网即可正常预览，离线则相关图片不可见。
- deploy/、singlefile/（构建产物）

注：src/raw-*.html 与各 components/*.html 是 build.js 的构建输入，已保留，
    `npm run build` 在本包内可直接跑通。

本地跑起来：
  npm install
  npm run build      # 生成 about/投影产物与 project 页面
  node serve.js      # 预览 http://127.0.0.1:8899

注意：本包是快照，不含 git 历史；改完请把变更同步回主仓库。
"""


def copy_file(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copy2(src, dst)


def main():
    shutil.rmtree(STAGE, ignore_errors=True)
    if os.path.exists(OUT):
        os.remove(OUT)                       # 覆盖式：旧包直接清掉
    top = os.path.join(STAGE, 'faye-portfolio-slim')

    for name in KEEP_ROOT:
        copy_file(os.path.join(ROOT, name), os.path.join(top, name))

    for d in KEEP_DIRS:
        shutil.copytree(os.path.join(ROOT, d), os.path.join(top, d),
                        ignore=shutil.ignore_patterns('__pycache__', '.DS_Store'))

    shutil.copytree(os.path.join(ROOT, 'assets'), os.path.join(top, 'assets'))
    shutil.rmtree(os.path.join(top, 'assets', 'projects'), ignore_errors=True)

    for item in KEEP_WORK:
        s = os.path.join(ROOT, 'work', item)
        d = os.path.join(top, 'work', item)
        if os.path.isdir(s):
            shutil.copytree(s, d)
        else:
            copy_file(s, d)

    with open(os.path.join(top, 'SLIM-README.txt'), 'w', encoding='utf-8') as f:
        f.write(README)

    n_files, total = 0, 0
    with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for base, _, files in os.walk(top):
            for fn in files:
                full = os.path.join(base, fn)
                z.write(full, os.path.relpath(full, STAGE))
                n_files += 1
                total += os.path.getsize(full)

    shutil.rmtree(STAGE, ignore_errors=True)
    print('已生成 %s' % OUT)
    print('文件数 %d 个，解压前 %.2f MB，压缩包 %.2f MB'
          % (n_files, total / 1024 / 1024, os.path.getsize(OUT) / 1024 / 1024))


if __name__ == '__main__':
    main()
