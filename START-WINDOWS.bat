@echo off
cd /d "%~dp0"
echo Install dependencies first using npm ci.
echo Configure .env.local from .env.example to enable the Supabase admin.
npm run dev
pause
