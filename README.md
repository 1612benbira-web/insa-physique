# Site de cours — Insa Diedhiou (Physique-Chimie)

Application web progressive (PWA) pour les cours du soir de l'École Mor Fall (Grand-Yoff, Dakar).

- **frontend/** : site statique (HTML/CSS/JS) → **Vercel**
- **backend/** : API Node.js + Express → **Render**
- **Base de données** : MongoDB Atlas (les PDF sont stockés dans MongoDB via GridFS, donc rien n'est perdu quand Render redémarre)

## Fonctions

- Page d'accueil qui présente le professeur et les cours du soir
- Ressources classées par niveau (6ème → Terminale) et par type (Examen passé, Exercices, Composition), avec recherche
- Consulter ou télécharger les PDF
- Espace professeur (mot de passe) : déposer et supprimer des PDF
- Installable sur téléphone, fonctionne hors ligne pour l'interface

## Déploiement pas à pas

### 1. MongoDB Atlas
1. Créer un cluster gratuit sur https://cloud.mongodb.com
2. *Database Access* : créer un utilisateur (nom + mot de passe)
3. *Network Access* : autoriser `0.0.0.0/0` (Render n'a pas d'IP fixe)
4. *Connect → Drivers* : copier l'URI et y ajouter le nom de base `/insa-physique`

### 2. Backend sur Render
1. Mettre le dossier sur GitHub
2. Render → *New → Blueprint* (ou *Web Service*) sur le dépôt ; `render.yaml` est fourni
   (si Web Service manuel : Root directory `backend`, Build `npm install`, Start `npm start`)
3. Variables d'environnement :
   - `MONGODB_URI` : l'URI Atlas
   - `ADMIN_PASSWORD` : le mot de passe du professeur
   - `JWT_SECRET` : généré automatiquement par le blueprint
   - `CLIENT_ORIGIN` : l'URL Vercel (ex. `https://insa-physique.vercel.app`) — à renseigner après l'étape 4
4. Noter l'URL, ex. `https://insa-physique-api.onrender.com`

> Le plan gratuit de Render s'endort après ~15 min sans visite : la première requête peut prendre ~30 s.

### 3. Configurer le frontend
Dans `frontend/js/config.js` : mettre `API_URL` (URL Render) et renseigner `phone` / `whatsapp` du professeur.

### 4. Frontend sur Vercel
Vercel → *Add New Project* → choisir le dépôt → **Root Directory : `frontend`** → Framework : *Other* → Deploy.
Puis retourner sur Render renseigner `CLIENT_ORIGIN` avec l'URL Vercel.

## Développement local

```bash
cd backend && cp .env.example .env   # compléter les valeurs
npm install && npm start             # API sur :4000
cd ../frontend && npx serve -l 3000  # site sur :3000
```

## Remarques

- Taille max d'un PDF : 20 Mo (modifiable dans `backend/server.js`)
- Atlas gratuit = 512 Mo : environ 100 à 200 PDF classiques
- Changer le mot de passe : modifier `ADMIN_PASSWORD` sur Render
