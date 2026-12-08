# Pupitre — Toute l'école, sur un seul pupitre.

Projet vitrine du 8 décembre 2026 : l'espace de gestion d'un collège, qui réunit l'emploi du temps, le carnet de notes, l'appel, les devoirs et les inscriptions en ligne (établissement, élèves, enseignants et notes fictifs).

## Ouvrir
Double-cliquez sur `index.html`. Aucun serveur, aucune connexion ni clé API n'est nécessaire : les polices (Bricolage Grotesque, Inter, JetBrains Mono, licence SIL OFL) sont intégrées dans `fonts.css`.

## Fonctions
- **Comptes validés par la direction** : un nouveau compte reste « en attente » et n'a accès à rien tant que la direction ne l'a pas validé. Dans la section « Comptes » (visible par la direction seulement, avec un compteur dans le menu), le directeur voit les demandes, attribue à chacun son rôle (il peut changer le profil demandé, les matières, l'élève ou les enfants), refuse une demande ou modifie le rôle d'un compte actif. La personne validée reçoit une notification.
- **Profils** : l'application ne s'ouvre qu'après connexion. À la création du compte, chacun indique le profil demandé :
  - **Professeur** : choisit la ou les deux matières dont il est responsable (une matière principale et une deuxième facultative) ;
  - **Élève** : choisit sa classe et son nom (un élève ne peut être lié qu'à un seul compte) ;
  - **Parent** : ajoute un ou plusieurs enfants, même dans des classes différentes ;
  - **Direction / Vie scolaire** : accès à tout l'établissement.
  Mots de passe d'au moins 8 caractères avec lettre et chiffre, enregistrés sous forme d'empreinte SHA-256 salée (jamais en clair), « Rester connecté », déconnexion. Quatre boutons de démonstration (Professeur, Élève, Parent, Direction) permettent d'essayer chaque profil.
- **Notifications** : une cloche avec compteur dans la barre du haut. Chacun ne reçoit que ce qui le concerne (présence, nouvelles notes, nouveaux examens, bilans).
- **Carnet de notes**
  - *Élève* : ne voit que ses propres notes : moyenne générale, rang, profil radar, notes de chaque évaluation avec la remarque du professeur.
  - *Parent* : la même vue pour chacun de ses enfants (onglets).
  - *Professeur* : s'il est responsable de deux matières, il passe de l'une à l'autre d'un toucher (notes, appel et examens suivent). « Appeler des élèves » réunit les élèves choisis (ou toute la classe) dans sa liste. Il saisit la note de chaque évaluation (ou « abs »), les moyennes se recalculent et l'élève et ses parents sont prévenus.
  - *Direction* : moyennes par matière et générales de chaque classe, recherche, filtres, tri, graphiques, bilan de chaque élève et bouton « Envoyer les bilans » (chaque élève reçoit le sien, chaque parent celui de chacun de ses enfants).
- **Bilan complet** : moyenne générale, rang, présence, moyennes par matière, prochains examens, dernières remarques des professeurs et appréciation, imprimable en PDF.
- **Appel**
  - *Professeur* : présent / absent / retard en un toucher, puis « Valider et envoyer ». La direction reçoit toute la classe, chaque parent reçoit uniquement la présence de son enfant.
  - *Direction* : toutes les séances, absences, retards, taux de présence et élèves les plus absents, classe par classe.
  - *Parent / élève* : la présence cours par cours et les totaux.
- **Devoirs & examens**
  - *Professeur* : programme un examen (classe, type, date, heure, cours au programme, remarque, ancien sujet en pièce jointe), puis saisit les résultats : présent ou absent, note et remarque après correction.
  - *Élève / parent* : examens à venir (compte à rebours), passés en attente de correction, absences, notes et remarques, cours au programme et anciens sujets à télécharger.
  - *Direction* : calendrier des prochains examens et les 3 meilleurs élèves de chaque matière, pour chaque classe.
  - *Élève* : son tableau personnel de devoirs à la maison (glisser-déposer, menu « Déplacer » au toucher et au clavier).
- **Emploi du temps** : du lundi au samedi, de 8 h à 17 h, pour 3 classes. Glisser-déposer ou toucher pour déplacer et échanger les créneaux. Chaque case accepte une matière, une pause déjeuner ou une nouvelle matière. « + Nouvelle matière… » l'ajoute à la liste commune de tous les utilisateurs (doublons refusés). Chaque créneau peut recevoir un nom, une note et une couleur.
- **Inscription** : formulaire vérifié champ par champ avec récapitulatif et numéro de dossier.
- **Thème clair / sombre** mémorisé, menu mobile, lien d'évitement, focus piégé dans les modales, animations réduites si le système le demande.

## À savoir
Ce projet fonctionne sans serveur : comptes, matières et emplois du temps sont enregistrés dans le navigateur (`localStorage`). Tous les comptes créés sur ce navigateur partagent donc les mêmes données (matières, notes, appels, examens, notifications), ce qui permet de tester tous les profils sur un seul ordinateur. Pour partager entre plusieurs appareils, il faudra brancher un serveur (par exemple une API Node.js avec une base de données) à la place du stockage local.

## Tests
```
pip install playwright
python -m playwright install chromium
python tests/test_e2e.py
```
38 scénarios lancés en desktop (1440×900) et en mobile (390×844). Résultats : `tests/RESULTATS.md`.
