# Médias hero (accueil et page gros)

Les réglages sont conservés dans `SiteSetting` : `hero-media` pour l'accueil et
`hero-media-gros` pour la page gros. Les routes publiques de lecture restent
disponibles sous `/settings/hero-media` et `/settings/hero-media/:slot`, et les
routes d'écriture restent protégées par les middlewares admin.

Les images de hero restent sur le compte Cloudinary existant. Les vidéos sont
envoyées directement du navigateur vers le compte Cloudinary dédié : l'admin
demande une signature à `POST /media/video-signature`, puis envoie le fichier
à `api.cloudinary.com`. Le serveur ne reçoit jamais les octets de la vidéo.
Le remplacement enregistre l'URL et l'identifiant Cloudinary; l'ancienne vidéo
est supprimée du compte correspondant à son URL après réussite de
l'enregistrement.

## Variables backend

Configurer les variables suivantes dans les environnements backend (et les
valeurs locales correspondantes dans `backend/.env`) :

- `CLOUDINARY_VIDEO_CLOUD_NAME`
- `CLOUDINARY_VIDEO_API_KEY`
- `CLOUDINARY_VIDEO_API_SECRET`
- `CLOUDINARY_VIDEO_UPLOAD_PRESET`

Le preset doit être signé et sa transformation entrante configurée dans
Cloudinary. Les variables `CLOUDINARY_*` existantes restent réservées aux
images produits et aux images hero.

## Limites d'envoi

- Vidéo : MP4, WebM ou MOV, 8 Mo maximum; une alerte est affichée au-delà de
  20 secondes.
- Image hero : 1 Mo maximum.
- L'admin affiche la progression, permet d'annuler l'envoi et confirme le poids
  final retourné par Cloudinary.

## Affichage

Le hero conserve une image poster Cloudinary (image fixe) et ne crée l'élément
vidéo qu'après l'affichage initial, sur écran d'au moins 768 px, sans
`saveData` et sans préférence `prefers-reduced-motion`. Les anciens médias sans
poster et les emplacements vides utilisent le dégradé de la charte graphique.
Le hook `useClientHeroMedia` charge le réglage de l'emplacement demandé; le
catalogue client partage le réglage de l'accueil.

Le service worker conserve les images Cloudinary au plus 60 jours et 300
entrées. Les requêtes vidéo, les uploads Cloudinary et les API de l'application
ne sont pas mises en cache.
