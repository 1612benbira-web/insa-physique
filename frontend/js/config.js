// ⚙️ Configuration du site — à modifier avant le déploiement
window.APP_CONFIG = {
  // URL de l'API déployée sur Render (sans slash final)
    API_URL: ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:4000' : 'https://insa-physique-api.onrender.com',

  // Informations du professeur (laisser vide pour masquer un bouton)
  PROF: {
    name: 'Insa Diedhiou',
    school: 'École Mor Fall',
    place: 'Grand-Yoff, Dakar',
    phone: '',     // ex: '+221 77 000 00 00' (affiche le bouton Appeler)
    whatsapp: '',  // ex: '221770000000' (chiffres uniquement, avec indicatif)
    schedule: 'Cours du soir — horaires à confirmer avec le professeur',
  },
};
