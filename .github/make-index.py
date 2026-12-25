import sys

old = open(sys.argv[1], encoding='utf-8').read()
cover = open(sys.argv[2], encoding='utf-8').read().strip('\n')


def sub(s, a, b):
    if s.count(a) != 1:
        raise SystemExit('patch: expected exactly one match for: ' + a[:70])
    return s.replace(a, b)


s = old
s = sub(s, '<html lang="en">', '<html lang="en" data-cover>')
s = sub(s, '<meta name="theme-color" content="#0d0d0d">', '<meta name="theme-color" content="#f4f6fb">')
icons = ('<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">\n'
         '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png">\n'
         '<link rel="manifest" href="/manifest.json">\n'
         '<link rel="apple-touch-icon" href="/icon-180.png">\n'
         '<link rel="stylesheet" href="/main.css">')
newicons = ('<link rel="icon" type="image/svg+xml" href="/study-icon.svg">\n'
            '<link rel="icon" type="image/png" sizes="32x32" href="/study-icon-32.png">\n'
            '<link rel="icon" type="image/png" sizes="16x16" href="/study-icon-16.png">\n'
            '<link rel="manifest" href="/manifest.json">\n'
            '<link rel="apple-touch-icon" href="/study-icon-180.png">\n'
            '<link rel="stylesheet" href="/main.css">\n'
            '<link rel="stylesheet" href="/study.css">')
s = sub(s, icons, newicons)
scripts = ('<script defer src="/boot.js"></script>\n'
           '<script defer src="/server.js"></script>\n'
           '<script type="module" src="/main.js"></script>')
newscripts = ('<script defer src="/boot.js"></script>\n'
              '<script defer src="/server.js"></script>\n'
              '<script defer src="/study.js"></script>')
s = sub(s, scripts, newscripts)
s = sub(s, '<body data-phase="boot">\n\n<main class="app" id="app">',
        '<body data-phase="boot">\n\n' + cover + '\n\n<main class="app" id="app">')
open(sys.argv[3], 'w', encoding='utf-8', newline='\n').write(s)
print('patched', len(s), 'chars')
