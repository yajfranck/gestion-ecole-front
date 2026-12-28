# syntax=docker/dockerfile:1
# Le stage build de Jenkins produit dist avant la création de cette image.
FROM nginx:1.28-alpine

# L'origine du backend est lue au démarrage dans BACKEND_CONFIG_FILE, monté par
# Docker Compose : elle change sans reconstruire ni republier l'image.
# Fournir uniquement l'origine, sans chemin ni slash final,
# ex. { "apiUpstream": "http://gestion-ecole-api:8080" }.
# À défaut de fichier, la variable API_UPSTREAM de l'environnement est utilisée.
ENV NGINX_ENVSUBST_FILTER=API_UPSTREAM \
    BACKEND_CONFIG_FILE=/etc/gestion-ecole/backend.json

# jq lit le fichier de configuration dans le hook d'entrypoint ci-dessous.
RUN apk add --no-cache jq

# En-tetes de securite des reponses de l'application, inclus dans chaque location :
# un « add_header » local annule ceux herites du bloc server. Le relais /api/ ne les
# inclut pas, Spring Security pose deja les siens.
# Styles : Angular insere les styles des composants dans des balises <style>. Scripts :
# aucun code en ligne, d'ou « inlineCritical: false » dans angular.json.
# blob: sert aux images et a la visionneuse de documents.
RUN <<'SHELL'
set -eu
mkdir -p /etc/nginx/snippets
cat > /etc/nginx/snippets/security-headers.conf <<'NGINX'
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com; img-src 'self' blob: data:; frame-src blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" always;
add_header X-Frame-Options "DENY" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "camera=(), geolocation=(), microphone=(), payment=(), usb=()" always;
# Valeur vide hors HTTPS : nginx n'envoie alors pas l'en-tete.
add_header Strict-Transport-Security $hsts_value always;
NGINX
SHELL

RUN <<'SHELL'
set -eu
mkdir -p /etc/nginx/templates
cat > /etc/nginx/templates/default.conf.template <<'NGINX'
map $http_x_forwarded_proto $forwarded_proto {
    default $scheme;
    https https;
}

# HSTS uniquement si le navigateur est arrive en HTTPS.
map $forwarded_proto $hsts_value {
    default "";
    https "max-age=31536000";
}

server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    location = /healthz {
        access_log off;
        default_type text/plain;
        return 200 "ok\n";
    }

    # « ^~ » : ce prefixe l'emporte sur les expressions regulieres de cache ci-dessous.
    location ^~ /api/ {
        proxy_pass ${API_UPSTREAM};
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $forwarded_proto;
        client_max_body_size 20m;
    }

    # Fichiers produits par le build : leur nom porte un hash de contenu, donc une
    # version livree ne change jamais. Les anciennes restent en cache sans nuire,
    # le nouvel index.html ne les reference plus.
    location ~* "-[A-Za-z0-9]{8}\.(?:js|css|woff2?|png|jpe?g|svg|webp|avif)$" {
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        include /etc/nginx/snippets/security-headers.conf;
    }

    # Fichiers copies de public/ sans hash (favicon, images) : gardes en cache mais
    # revalides a chaque chargement, sinon le navigateur applique sa propre
    # heuristique de fraicheur et peut servir une version remplacee.
    location ~* "\.(?:ico|png|jpe?g|svg|webp|avif|gif|woff2?|json|txt|webmanifest)$" {
        add_header Cache-Control "no-cache" always;
        include /etc/nginx/snippets/security-headers.conf;
    }

    # Le document HTML decide quelles versions des fichiers ci-dessus sont chargees :
    # il ne doit jamais etre conserve. « always » couvre aussi les reponses d'erreur,
    # et la regle est repetee sous location / car les routes Angular (/establishments/…)
    # y sont servies par le repli try_files.
    location = /index.html {
        add_header Cache-Control "no-store" always;
        include /etc/nginx/snippets/security-headers.conf;
    }

    location / {
        add_header Cache-Control "no-store" always;
        include /etc/nginx/snippets/security-headers.conf;
        try_files $uri $uri/ /index.html;
    }
}
NGINX
SHELL

RUN <<'SHELL'
set -eu
mkdir -p /docker-entrypoint.d
# Suffixe .envsh : /docker-entrypoint.sh source ce fichier, donc API_UPSTREAM
# survit jusqu'a 20-envsubst-on-templates.sh. Prefixe 05 : le tri est en
# version (sort -V), ce hook passe donc avant la substitution du template.
cat > /docker-entrypoint.d/05-api-upstream.envsh <<'HOOK'
# Pas de « set -eu » ici : ce fichier est source, les options modifieraient le
# shell de l'entrypoint. Chaque echec sort donc explicitement.

config_file="${BACKEND_CONFIG_FILE:-/etc/gestion-ecole/backend.json}"

if [ -f "$config_file" ]; then
    api_upstream=$(jq -r 'if (.apiUpstream | type) == "string" then .apiUpstream else empty end' "$config_file")
    if [ -z "$api_upstream" ]; then
        echo "05-api-upstream: ERREUR : $config_file ne fournit pas de chaine « apiUpstream »." >&2
        exit 1
    fi
elif [ -n "${API_UPSTREAM:-}" ]; then
    api_upstream="$API_UPSTREAM"
else
    echo "05-api-upstream: ERREUR : ni $config_file ni la variable API_UPSTREAM ne fournissent l'origine du backend." >&2
    exit 1
fi

# envsubst ne signale pas une valeur absente ou invalide : il laisse
# « ${API_UPSTREAM} » ou produit « proxy_pass ; », et nginx echoue alors sur un
# message sans rapport avec la configuration. Le controle a lieu donc ici.
case "$api_upstream" in
    http://*|https://*) ;;
    *)
        echo "05-api-upstream: ERREUR : apiUpstream doit commencer par http:// ou https:// ; valeur lue : $api_upstream" >&2
        exit 1
        ;;
esac

# Un chemin ou un slash final remplacerait le prefixe /api/ de la requete :
# le backend recevrait /v1/... au lieu de /api/v1/...
if printf '%s' "$api_upstream" | sed 's|^https\{0,1\}://||' | grep -q '/'; then
    echo "05-api-upstream: ERREUR : apiUpstream doit se limiter a l'origine, sans chemin ni slash final ; valeur lue : $api_upstream" >&2
    exit 1
fi

# Exporte : 20-envsubst-on-templates.sh est lance comme processus fils.
export API_UPSTREAM="$api_upstream"
echo "05-api-upstream: /api/ sera relaye vers $API_UPSTREAM"
HOOK
# Sans le bit executable, /docker-entrypoint.sh ignore le fichier en le
# journalisant « not executable » et nginx demarre sans substitution.
chmod +x /docker-entrypoint.d/05-api-upstream.envsh
SHELL

# Le build Angular change a chaque livraison : cette couche vient en dernier
# pour que les couches de configuration ci-dessus restent dans le cache.
COPY dist/gestion_ecole_front/browser/ /usr/share/nginx/html/

EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
