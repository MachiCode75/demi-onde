# Jeu du demi-cercle

Mini-jeu en duo inspiré de Wavelength. Un joueur place une jauge sur une échelle (meilleure ↔ pire note), l'autre doit deviner la position en connaissant le sujet.

## Fonctionnalités

- **Salons privés** : création et connexion par code à 6 caractères
- **Chat intégré** : communication écrite entre les joueurs
- **Rôles alternés** : devineur / fait deviner à chaque manche
- **Thème** : choisi par le fait deviner, change tous les 2 tours
- **Scores** : calculés selon la précision du devineur (0-100 pts par manche)

## Installation

```bash
npm install
```

## Développement

```bash
npm run dev
```

Ouvre [http://localhost:3000](http://localhost:3000)

## Production

```bash
npm start
```

Variables d'environnement :
- `PORT` : port du serveur (défaut : 3000)
- `NODE_ENV` : `production` en prod

## Déploiement avec Docker

```bash
docker build -t jeu-demi-cercle .
docker run -p 3000:3000 jeu-demi-cercle
```

## Déploiement en ligne

Compatible avec :
- **Railway** : `railway up` ou connexion GitHub
- **Render** : Web Service, build `npm install`, start `npm start`
- **Heroku** : `git push heroku main`
- **Fly.io** : `fly launch` puis `fly deploy`

## Règles du jeu

1. Les deux joueurs rejoignent le même salon
2. Chaque manche : un fait deviner, l'autre devine
3. Le fait deviner choisit un thème (tous les 2 tours)
4. Il donne un sujet précis dans ce thème
5. Il place la jauge (gauche = meilleure note, droite = pire)
6. Le devineur clique sur le demi-cercle pour estimer la position
7. Les points sont attribués selon la précision
8. Les rôles s'inversent à la manche suivante
