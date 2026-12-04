#!/usr/bin/env bash
# Met le site compilé (dist/) en ligne : conteneur $web d'un compte de stockage Azure en mode « site web statique ».
# Lancé par le workflow GitHub depuis dist/, avec dans l'environnement :
#   ACCOUNT : nom du compte de stockage   SAS : jeton SAS limité au service Blob (secret GitHub)
# Le stockage Azure ne sait pas ajouter d'en-têtes de sécurité : la CSP est dans une balise <meta> de index.html
# (vite.config.js). Ici on fixe seulement, fichier par fichier, le type et la durée de cache.
set -euo pipefail
SAS="${SAS#\?}" # le portail donne le jeton avec ou sans « ? » devant

LONG='public, max-age=31536000, immutable' # assets/ : nom qui change à chaque version ; videos/ : lues avec ?v=<empreinte>
SHORT='no-cache'                            # le reste : le navigateur revérifie à chaque visite

type_of() {
  case "$1" in
    html) echo 'text/html; charset=utf-8' ;;  js) echo 'text/javascript; charset=utf-8' ;;
    css) echo 'text/css; charset=utf-8' ;;    json) echo 'application/json' ;;
    svg) echo 'image/svg+xml' ;;              jpg) echo 'image/jpeg' ;;  png) echo 'image/png' ;;  webp) echo 'image/webp' ;;
    mp4) echo 'video/mp4' ;;                  glb) echo 'model/gltf-binary' ;;
    woff2) echo 'font/woff2' ;;               woff) echo 'font/woff' ;;  txt) echo 'text/plain; charset=utf-8' ;;
    *) echo "type inconnu : .$1 (à ajouter dans tools/deploy-azure.sh)" >&2; exit 1 ;;
  esac
}

AZ=(--only-show-errors --overwrite --no-progress --account-name "$ACCOUNT" --sas-token "$SAS")

# d'abord les sous-dossiers (code, vidéos, modèle 3D) : un envoi par (dossier, extension), chaque groupe a le même type et le même cache
find . -mindepth 2 -type f | sed 's|^\./||' | while read -r f; do echo "${f%%/*} ${f##*.}"; done | sort -u |
while read -r dir ext; do
  case "$dir" in assets | videos) cache=$LONG ;; *) cache=$SHORT ;; esac
  ct=$(type_of "$ext")
  echo "→ $dir/*.$ext  ($ct · $cache)"
  az storage blob upload-batch "${AZ[@]}" -d '$web' -s . --pattern "$dir/*.$ext" \
    --content-type "$ct" --content-cache-control "$cache" > /dev/null
done

# fichiers à la racine : un par un (un motif « *.jpg » prendrait aussi ceux des sous-dossiers), index.html en
# DERNIER : tant qu'il n'est pas remplacé, les visiteurs gardent l'ancienne version, dont les fichiers sont encore là
for f in $(ls -p | grep -v / | grep -vx index.html) index.html; do
  ct=$(type_of "${f##*.}")
  echo "→ $f  ($ct · $SHORT)"
  az storage blob upload "${AZ[@]}" -c '$web' -f "$f" -n "$f" --content-type "$ct" --content-cache-control "$SHORT" > /dev/null
done
echo "Envoi terminé (adresse du site : portail Azure, compte $ACCOUNT, « Site web statique »)"
