# syntax=docker/dockerfile:1
# Le stage build de Jenkins produit dist avant la création de cette image.
FROM nginx:1.28-alpine

COPY dist/gestion_ecole_front/browser/ /usr/share/nginx/html/

# API_UPSTREAM est fourni par Docker Compose, ex. http://gestion-ecole-api:8080.
# Fournir uniquement l'origine du backend, sans chemin ni slash final.
ENV NGINX_ENVSUBST_FILTER=API_UPSTREAM

RUN <<'SHELL'
set -eu
mkdir -p /etc/nginx/templates
cat > /etc/nginx/templates/default.conf.template <<'NGINX'
map $http_x_forwarded_proto $forwarded_proto {
    default $scheme;
    https https;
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

    location /api/ {
        proxy_pass ${API_UPSTREAM};
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $forwarded_proto;
        client_max_body_size 20m;
    }

    location = /index.html {
        add_header Cache-Control "no-store";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
NGINX
SHELL

EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
