Мені потрібно повністю замінити вміст репозиторію новою грою. Архів `balahan-game.zip` лежить у корені Codespace (завантаж його, якщо ще ні). Все старе в репозиторії треба видалити повністю.

Виконай по порядку, нічого не пропускай і не вигадуй:

1. Розпакуй архів ПОЗА репозиторієм: `rm -rf ~/update && mkdir -p ~/update && unzip -o balahan-game.zip -d ~/update`. Якщо розпакувалась вкладена папка (наприклад `~/update/balahan`), працюй з її вмістом. Переконайся, що там є `index.html`, `app.js`, `style.css`, `vercel.json`, `assets/img/` і `assets/audio/`.
2. Видали все старе з робочої копії, КРІМ `.git`, `.env`, `.env.local`, `.vercel` та самого `balahan-game.zip`: `find . -mindepth 1 -maxdepth 1 ! -name .git ! -name .env ! -name .env.local ! -name .vercel ! -name balahan-game.zip -exec rm -rf {} +`.
3. Скопіюй нову гру в корінь: `rsync -a --exclude .git ~/update/ ./` (якщо є вкладена папка, копіюй її вміст: `rsync -a --exclude .git ~/update/balahan/ ./`).
4. Перевір: `ls -a` має показати лише `index.html`, `app.js`, `style.css`, `vercel.json`, `package.json`, `README.md`, `COPILOT_PROMPT.md`, `.gitignore`, `assets/`, а також `.git` і архів. У `assets/img/` мають бути `living.jpg`, `yard.jpg`, `street.jpg`, `tv.jpg`, а в `assets/audio/` мають бути `to-yard.mp3`, `to-street.mp3`, `tv.mp3`, `home.mp3`, `door.mp3`. Папок `api/`, `src/`, `public/`, `scripts/`, `tests/`, `dist/`, `supabase/`, `node_modules/` і файлів `package-lock.json`, `vite.config.js` бути не повинно. Якщо щось лишилось, видали це й повідом.
5. Видали архів із робочої копії, щоб не потрапив у коміт: `rm -f balahan-game.zip`.
6. Перевір синтаксис: `node --check app.js`.
7. `git add -A && git status --short` і покажи мені список змін.
8. Якщо все гаразд: `git commit -m "Балаган: нова гра-квест (вітальня, двір, вулиця, телевізор)" && git push`.
9. Надішли мені: вивід кроків 4, 6, 7 і результат push.

Нічого не запускай у Supabase і не чіпай змінні середовища, цим займуся я окремо.
