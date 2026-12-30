# Tombola du quartier

Application web pour organiser une tombola de quartier : lots, tickets disponibles, participants et résultat du tirage. Une interface organisateur est également incluse.

## Technologies

- HTML, CSS et JavaScript côté navigateur
- Supabase pour les données et les opérations de gestion

## Configuration

Le client Supabase est initialisé dans `config.js`. Configurez-y les paramètres correspondant à votre projet Supabase avant de publier l’application. Ne placez jamais de clé privilégiée ou de secret dans du code envoyé au navigateur.

## Fichiers principaux

- `index.html` : structure de la page
- `app.js` : affichage et interactions de la tombola
- `admin.js` : fonctions de l’espace organisateur
- `config.js` : initialisation du client Supabase
- `style.css` : présentation
