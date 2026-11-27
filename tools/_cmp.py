# -*- coding: utf-8 -*-
import re
import difflib

def text_lines(path):
    s = open(path, encoding='utf-8').read()
    m = re.search(r'<main[^>]*>([\s\S]*?)</main>', s)
    body = m.group(1) if m else s
    body = re.sub(r'<script[\s\S]*?</script>', ' ', body)
    body = re.sub(r'<style[\s\S]*?</style>', ' ', body)
    txt = re.sub(r'<[^>]+>', '\n', body)
    lines = [l.strip() for l in txt.split('\n')]
    return [l for l in lines if l]

a = text_lines(r'E:\MyProjects\作品集\canva-portfolio\src\projects\02-omnichannel-growth.html')
b = text_lines(r'D:\下载\stitch_project2.1 (2)\code.html')

print('现有正文行数=%d | 新版行数=%d' % (len(a), len(b)))
diff = difflib.unified_diff(a, b, lineterm='', n=0)
cnt_add = cnt_del = 0
for line in diff:
    if line.startswith('+++') or line.startswith('---'):
        continue
    if line.startswith('+'):
        cnt_add += 1
        print('新增:', line[1:][:90])
    elif line.startswith('-'):
        cnt_del += 1
        print('删除:', line[1:][:90])
print('\n新增 %d 行 / 删除 %d 行' % (cnt_add, cnt_del))

# 新版的锚点/小节
s = open(r'D:\下载\stitch_project2.1 (2)\code.html', encoding='utf-8').read()
print('\njs-sec 数量:', len(re.findall(r'class="[^"]*\bjs-sec\b[^"]*"', s)))
print('h2 标题:')
for h in re.findall(r'<h2[^>]*>([\s\S]*?)</h2>', s):
    print('  - ', re.sub(r'<[^>]+>', '', h).strip()[:60])
print('图片引用:', re.findall(r'<img[^>]*src="([^"]+)"', s))
