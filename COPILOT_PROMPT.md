# Промпт для Copilot (agent mode, Codespaces)

Скопіюй усе нижче в Copilot Chat:

---
Мені потрібно повністю замінити вміст репозиторію новою грою. Архів `balahan-update.zip` лежить у корені Codespace (завантаж його, якщо ще ні). Стару гру (Clicker Nations) треба видалити повністю.

Виконай по порядку, нічого не пропускай і не вигадуй:

1. Розпакуй архів ПОЗА репозиторієм: `rm -rf ~/update && mkdir -p ~/update && unzip -o balahan-update.zip -d ~/update`. Якщо розпакувалась вкладена папка, працюй з її вмістом. Переконайся, що в `~/update` є `index.html`, `app.js`, `style.css`, `vercel.json`, `supabase/schema.sql`.
2. Видали все старе з робочої копії, КРІМ `.git`, `.env`, `.env.local`, `.vercel` та самого `balahan-update.zip`: `find . -mindepth 1 -maxdepth 1 ! -name .git ! -name .env ! -name .env.local ! -name .vercel ! -name balahan-update.zip -exec rm -rf {} +`.
3. Скопіюй нову гру в корінь: `rsync -a --exclude .git ~/update/ ./` (з вмісту розпакованої папки).
4. Перевір: `ls -a` має показати лише `index.html`, `app.js`, `style.css`, `vercel.json`, `package.json`, `README.md`, `COPILOT_PROMPT.md`, `.gitignore`, `supabase/`, а також `.git` і архів. Папок `api/`, `src/`, `public/`, `scripts/`, `tests/`, `dist/`, `node_modules/` і файлів `package-lock.json`, `vite.config.js` бути не повинно. Якщо щось лишилось, видали це й повідом.
5. Видали архів із робочої копії, щоб не потрапив у коміт: `rm -f balahan-update.zip`.
6. Перевір синтаксис: `node --check app.js`.
7. `git add -A && git status --short` і покажи мені список змін (очікується багато видалених файлів і кілька нових).
8. Якщо все гаразд: `git commit -m "Нова гра: Балаган (абсурдні міні-ігри); стару гру видалено" && git push`.
9. Надішли мені: вивід кроків 4, 6, 7 і результат push.

Нічого не запускай у Supabase і не чіпай змінні середовища, цим займуся я окремо.
---

Після push Vercel сам задеплоїть. Якщо збірка впаде через старий пресет Vite, у Vercel: Settings → Build & Development → Framework Preset: Other, вимкни Override для Build Command й Output Directory.
