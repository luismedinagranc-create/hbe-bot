# Bot de SGMAS (HBE) · gratis con GitHub Actions

No hace falta servidor. GitHub ejecuta el bot solo cuando hay servicios en cola, cada ~5 minutos.

## Puesta en marcha
1. En GitHub crea un repositorio **público** nuevo (así las ejecuciones son gratis e ilimitadas; aquí no hay claves, van en "Secrets") y sube el contenido de esta carpeta. Importante: que se suba también la carpeta oculta `.github`.
2. Repositorio -> Settings -> Secrets and variables -> Actions -> pestaña **Secrets** -> New repository secret:
   - `SUPABASE_URL` = https://iijodqwzaealfwamwuvb.supabase.co
   - `SUPABASE_SERVICE_ROLE_KEY` = Supabase -> Project Settings -> API -> service_role (secreta)
3. Pestaña **Actions** -> activa los workflows -> "Bot SGMAS" -> Run workflow para probar.
4. Arranca en **modo prueba** (no guarda en SGMAS). Cuando lo veas bien: Settings -> Secrets and variables -> Actions -> pestaña **Variables** -> New variable: `ENVIAR` = `1`.

Notas: GitHub puede retrasar las ejecuciones programadas unos minutos, y pausa las programadas si el repositorio pasa 60 días sin actividad (entra en Actions y pulsa "Enable").
