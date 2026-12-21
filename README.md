# Import Factures ELIS - prototype GitHub Pages

## Mise en ligne
1. Décompresser le ZIP.
2. Créer un dépôt GitHub **privé** si disponible selon votre abonnement et la politique informatique de votre organisation. Ne publier **aucune facture** ni export de données dans le dépôt.
3. Déposer `index.html` et le dossier `assets` à la racine du dépôt.
4. Dans GitHub : Settings > Pages > Build and deployment > Deploy from a branch > main / root > Save.
5. Ouvrir l'adresse GitHub Pages du dépôt. Les fichiers PDF restent sur le poste, traités par JavaScript.

## Fonctionnement actuel
- Drag and drop de plusieurs PDF ; un badge par facture.
- Le bouton « Retirer » supprime une facture de la session et de l'indexation après confirmation, sans effacer le fichier PDF original. Ses modifications et annotations non téléchargées sont perdues.
- Dans chaque facture, le champ **Code facture Sage** permet l'indexation ; le badge est orange tant que le code est absent ou invalide, vert lorsqu'il est valide. « Voir PDF » ouvre un aperçu continu : les pages se chargent au défilement, avec zoom et annotations sur chaque page. Les PDF indexés sont téléchargeables individuellement ou en ZIP depuis le tableau de bord. Le nom de chaque PDF est exactement le code Sage saisi ; les codes invalides ou en double bloquent leur téléchargement.
- Le tableau de bord permet de télécharger en ZIP tous les TXT Sage valides à partir des modifications sauvegardées ; les AVOIR et factures invalides sont exclus et leurs motifs affichés. Les noms identiques sont numérotés pour éviter tout écrasement.
- Les annotations sont intégrées aux PDF téléchargés ; les fichiers originaux ne sont pas modifiés. Le ZIP contient uniquement les factures avec un code valide. Vérifier les documents avant envoi en validation.
- PDF.js inclus localement dans `assets/vendor` pour l'extraction du texte avec coordonnées.
- Lecture des articles, tailles, quantités, tarifs et montants sur les factures ELIS de structure connue ; valeurs non confirmées en orange.
- Champs d'en-tête, filtrage par unité, corrections manuelles, visualisation du PDF, contrôle de l'écart et export **CSV de contrôle**.
- Le CSV conserve les colonnes existantes et ajoute `Code TVA` : `001` (20 %), `002` (10 %), `003` (5,5 %) ; les lignes séparées « Frais de recouvrement » et « Frais d'impression » utilisent `099` (0 %).
- Les factures « AVOIR » sont identifiées par une étiquette et ne peuvent pas être exportées.
- Le TXT Sage X3 suit le modèle fourni : en-tête `E`, lignes `L`, champs séparés par `;`, CRLF et ligne finale `L;`. Les uniformes sont regroupés par unité de livraison, produit, TVA et prix hebdomadaire, même si leurs lignes sont séparées dans le PDF.
- Pour chaque groupe d'uniformes, les quantités et montants facturés du PDF sont additionnés. Si le calcul quantité × prix hebdomadaire × coefficient diffère du montant PDF de 0,05 € au maximum, le prix unitaire exporté est le montant PDF divisé par la quantité, avec 6 décimales ; sinon l'export est bloqué. Chaque ligne source est également contrôlée contre la même limite. Une correction d'arrondi est signalée dans l'aperçu.
- Pour les couvertures Linge, quantité, prix hebdomadaire et montant initial proviennent de la ligne article du PDF et sont contrôlés à 0,05 € près. Chaque sous-total est vérifié séparément : s'il concerne une seule unité et un article, ce montant net est conservé pour cette unité. Si plusieurs unités partagent un sous-total, il est réparti entre elles selon les quantités, avec attribution des centimes par plus forts restes. Les quantités restent inchangées ; l'écran affiche les montants PDF et les montants retenus. Le traitement est bloqué si mouvements et sous-total de section ne concordent pas, ou si plusieurs articles à répartir ont des libellés ou tarifs différents.
- Le total des lignes TXT est comparé au HT de l'en-tête. En cas de rateio, la TVA est également estimée par taux sur les montants des lignes et comparée à celle de la facture ; les règles d'arrondi effectives de Sage doivent être vérifiées lors de l'import. Toute incohérence bloque le TXT.
- Pour les frais et les autres mouvements, le montant facturé du PDF reste prioritaire et détermine le prix unitaire. Le calcul mensuel n'est pas appliqué une seconde fois.
- Les frais globaux de recouvrement et d'impression sont répartis à parts égales entre les unités détectées ; leur code produit est `A000821` et leur code TVA `099`.
- Référentiel des 28 noms d'unités et 13 tarifs dans `assets/data.js`.
- OCR Tesseract.js de secours : bouton OCR page. Il requiert une connexion Internet pour charger la bibliothèque et les modèles de langue. Il produit du texte à vérifier, sans modifier automatiquement les montants.

## Limites importantes
- **Prototype à valider** : l'extraction de certaines lignes et des couvertures peut être incomplète. Le contrôle de l'écart HT et la vérification visuelle sont obligatoires.
- Le TXT doit être vérifié dans l'environnement Sage X3 du client avant utilisation en production.
- Aucun stockage permanent : actualiser la page efface les données de la session.
- Les codes et annotations de l'indexation sont conservés uniquement dans la session ; télécharger les PDF avant de quitter ou d'actualiser. Les annotations utilisent les caractères latins courants et doivent tenir dans la page. Ajouter une annotation peut invalider une signature numérique existante.
- Les PDF non textuels nécessitent l'OCR manuel de secours ; les résultats OCR ne sont pas convertis automatiquement en lignes comptables.
- Le tarif fourni pour Tunique F Trendy (0,37) diffère des PDF (0,39) ; le tarif PDF est prioritaire.
- Ne pas mettre les documents d'entreprise sur GitHub, même dans le dépôt source. Vérifier l'autorisation de l'entreprise avant la publication.

## Développement
- `assets/parser.js` : extraction et interprétation PDF.
- `assets/data.js` : référentiel unités, codes, tarifs.
- `assets/app.js` : interface, corrections, contrôle et export.
- `assets/indexation.js` : indexation locale, annotations et téléchargements PDF/ZIP.
- `assets/style.css` : esthétique.
- `assets/vendor/pdf.mjs`, `pdf.worker.mjs` : Mozilla PDF.js.
- `assets/vendor/pdf-lib.min.js` (MIT) et `jszip.min.js` (MIT) : annotations PDF et archive ZIP ; licences dans `assets/vendor`.

Le site est statique et n'exige pas de backend. L'ouverture directe du fichier HTML via `file://` peut bloquer les modules JavaScript ; utiliser GitHub Pages ou un serveur statique local autorisé.
