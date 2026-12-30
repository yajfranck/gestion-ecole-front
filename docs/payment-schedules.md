# Frais, règlements et échéanciers

La page **Finances** propose la vue **Frais** pour configurer le tarif et son règlement, et la vue **Échéances** pour suivre les versements. L’ancien onglet **Modalités** a été retiré. Les types de frais système gardent leurs codes et libellés protégés ; leur priorité et leur caractère bloquant sont configurables comme pour les types personnalisés.

## Créer un frais et son règlement

Le parcours comporte trois étapes :

1. **Tarif et élèves concernés** : nom, type, montant, devise et portée (année, classes ou élève).
2. **Règlement** : intégral, en tranches, différé ou périodique ; dates, acompte et minimum à l’inscription. Le périmètre est celui du frais, sans nouvelle sélection d’année ou de classes. Les dates fixes sont saisies uniquement à cette étape. L’échéance technique du frais est la dernière date du calendrier.
3. **Vérification** : total par élève, minimum à l’inscription, estimation des créances et calendrier des versements. Un acompte est inclus dans le total et daté à l’inscription. Les pourcentages des tranches portent sur le solde après acompte.

Le calcul de l’aperçu utilise des centimes entiers, compense les arrondis dans le dernier versement et conserve le jour d’origine après un mois plus court. Les dates personnalisées sont ordonnées et distinctes. Leurs valeurs sont toutes vides pour une répartition égale, ou toutes renseignées. En récurrence, l’aperçu présente la période complète ; le montant individuel dépend des périodes restantes à l’inscription.

Les champs requis portent l’astérisque rouge commun au projet. La progression et l’envoi sont bloqués si le tarif, la portée ou le calendrier sont invalides. Le nouveau composant `FeePaymentEditorComponent` gère les champs de règlement ; les règles de validation et l’aperçu sont partagés avec le récapitulatif.

**Modifier**, sur la ligne d’un frais, rouvre le même formulaire prérempli (`PUT .../tuition-fees/{feeId}`, droits `can_tuition_create` et `can_tuition_fee_type_read`). Dès qu’un élève doit le frais, seuls son nom, sa description et l’ajout de classes restent modifiables. Un règlement que ce formulaire ne peut pas représenter est conservé tel quel, sauf choix contraire.

Le formulaire effectue un seul `POST .../tuition-fees` avec `paymentTerms`. L’API crée dans une même transaction le frais, ses règles par défaut et les échéanciers des élèves déjà inscrits. Une erreur annule tout. L’ajout de règles exige `can_payment_plan_create` en plus des droits de création d’un frais. Sans ce droit, l’interface conserve la création historique et omet `paymentTerms`. Les anciennes versions et les échéanciers existants sont conservés ; aucun modèle partagé n’est supprimé du serveur.

## Inscrire un élève

L’étape financière affiche les modalités autorisées, les remises et les conditions de confirmation. L’aperçu est calculé par le serveur. Lorsqu’un choix est obligatoire, la confirmation reste bloquée jusqu’à une sélection valide. Les paiements antérieurs sont déduits des soldes et les échéanciers déjà configurés sont conservés. Une remise, l’approbation d’un report et une dérogation au minimum exigent une permission spécifique et un motif.

## Reprendre un calcul refusé à l’inscription

L’inscription affiche le règlement déjà défini pour chaque frais. Lorsqu’un seul règlement est disponible, il est présenté directement ; plusieurs possibilités conservent un sélecteur. Les dérogations et réductions nécessitent un motif de 1 à 1 000 caractères. Un brouillon incomplet conserve sa saisie ; une lecture sans sa dérogation non justifiée permet de retrouver les champs, mais ne rend jamais l’inscription confirmable.

Après un refus, le dernier calcul réussi reste visible pour permettre une correction. Il est explicitement signalé comme ancien et ne permet pas de confirmer l’inscription. Un changement d’élève, de classe ou d’année efface cet ancien résultat et annule les requêtes devenues obsolètes. Les erreurs métier reconnues sont expliquées en français ; les autres refus restent bloquants. L’acceptation d’une avance ne contourne pas le minimum d’un règlement configuré, notamment un versement marqué comme requis à l’inscription.

## Suivre et corriger les règlements

La vue **Échéances** permet de filtrer par élève, classe, type de frais, dates, statut et retard. Le dossier financier présente les totaux par devise, les échéances, les paiements, le crédit et l’historique. Il permet les encaissements groupés, les affectations manuelles, les reports, les rééchelonnements, les remises, les exonérations et les remboursements. Les montants déjà réglés restent conservés lors d’un rééchelonnement. Les corrections demandent un motif et sont historisées.

Les rappels sont des notifications internes visibles par l’administration et les tuteurs actuellement liés à l’élève. La fréquence et le délai d’anticipation sont configurables. Aucun SMS, courriel ou pénalité automatique n’est envoyé/appliqué.

## Télécharger un reçu PDF

Chaque paiement enregistré peut produire un reçu PDF JasperReports, sous réserve de `can_payment_receipt_read`. Le même bouton est disponible dans le reçu de l’historique financier, dans les paiements du dossier financier et dans la liste des reçus après confirmation d’une inscription.

Le téléchargement authentifié appelle `GET /establishments/{id}/school-years/{année}/payments/{paiement}/receipt/pdf`. Aucun jeton n’est placé dans l’URL. L’API vérifie la licence, le périmètre, l’année et le paiement avant de générer le document. Télécharger un reçu ne crée aucun encaissement ni nouveau numéro. Les montants, l’identité et le moyen de paiement proviennent du reçu historique ; les paiements ultérieurs ne changent pas le solde affiché sur ce reçu.

Le modèle backend est `src/main/resources/reports/payment-receipt.jrxml`, compilé pendant la phase Maven `compile` en `target/classes/reports/payment-receipt.jasper`. Le PDF A5 utilise la police DejaVu Sans embarquée. L’en-tête reprend le nom/code actuels de l’établissement et le nom de l’année. Les dates de paiement sont affichées dans le fuseau de l’établissement. Aucun logo, adresse ou signature n’est inventé.

Côté front, `components/tuition/payment-receipt-download/` factorise le bouton et ses erreurs, `service/tuition-service/` récupère le PDF et `service/file-download-service/` gère le fichier temporaire du navigateur. Les boutons restent utilisables après une erreur ; les doubles clics sont bloqués et une réponse d’un autre contexte est ignorée. L’API doit être recompilée puis utilisée avec le front mis à jour.

## Accès et fiabilité

Les permissions sont vérifiées dans l’interface et dans le backend. Les nouvelles permissions concernent les modalités (`can_payment_plan_*`), les échéanciers (`can_payment_schedule_*`), les affectations, remboursements, rappels et annulations d’inscription. Le catalogue détaillé est dans [frontend-permission-endpoints.md](frontend-permission-endpoints.md).

Chaque opération financière réutilise la même clé d’idempotence après une erreur tant que son contenu reste identique ; une modification du contenu produit une nouvelle clé. Les réponses périmées après un changement de dossier sont ignorées. Les écrans d’inscription et du portail parent sont chargés à leur ouverture afin de limiter le poids initial.

Validation : tests Angular sous ChromeHeadless, compilation de production et audit des permissions. Les contrats backend restent décrits dans `doc-api.md` et `swagger.yaml` du dépôt backend.

## Fichiers du parcours intégré

Côté interface :

- `components/tuition/tuition-fee-wizard/` : parcours et tests adaptés aux trois étapes (TypeScript, HTML et spec).
- `components/tuition/fee-payment-editor/` : composant de règlement réutilisable (TypeScript, HTML, CSS et spec).
- `components/tuition/tuition-workspace/` : retrait de l’onglet et de son chargement (TypeScript, HTML et spec).
- `components/tuition/payment-plan-manager/` : ancien gestionnaire supprimé (TypeScript, HTML, CSS et spec).
- `models/payment-schedule/fee-payment.model.ts` et `models/tuition/tuition.model.ts` : saisie et contrat de création.
- `shared/fee-payment.ts` et sa spec : validation et calendrier du récapitulatif.
- `core/feature-permissions.ts`, `core/permission.interceptor.ts` et sa spec : navigation et contrôle conditionnel des droits.
- `docs/frontend-permission-endpoints.md` et ce document : fonctionnement et contrat actualisés.

Les chemins d’interface ci-dessus sont relatifs à `src/app`, sauf les documents.

Côté API, dans le projet `gestion-ecole` :

- `tuition/api/dto/CreateTuitionFeeRequest.java` et `tuition/application/CreateTuitionFeeCommand.java` : règles facultatives dans la commande de création.
- `tuition/api/controller/TuitionController.java` : permission conditionnelle.
- `tuition/application/TuitionApplicationService.java` et `tuition/application/PaymentScheduleManager.java` : enregistrement atomique avant initialisation des créances.
- `src/test/java/com/galactique/gestionecole/tuition/api/TuitionControllerTests.java` : création intégrée, annulation et permissions.
- `README.md`, `doc-api.md` et `swagger.yaml` : documentation actualisée.

Les chemins Java de production sont relatifs à `src/main/java/com/galactique/gestionecole`. Le front et l’API mis à jour doivent être utilisés ensemble. Aucun changement de schéma de base de données n’est nécessaire.


## Ordre facultatif de paiement

Dans **Finances > Paramètres > Types de frais**, le panneau **Priorité des paiements** permet d’activer l’obligation d’ordre, de déplacer chaque type avec les flèches et de choisir si le type bloque les suivants. Le rang est visible, y compris pour les types système. L’enregistrement demande confirmation. Le minimum obligatoire à l’inscription reste indépendant du caractère bloquant.

La fonction est désactivée par défaut. Les modes proposés exigent soit le règlement intégral des frais précédents, soit le règlement de toutes leurs échéances actuellement exigibles. La configuration concerne l’établissement et ses années ; les contrôles financiers portent sur l’élève et l’année du versement. Les modifications nécessitent `can_tuition_fee_type_update` ; `can_tuition_fee_type_read` permet la consultation. Une version périmée exige de recharger avant de soumettre de nouveau.

Les réponses serveur `paymentEligibility` alimentent les cadenas, les rangs et les motifs de blocage. Les encaissements simples et les affectations manuelles bloqués sont désactivés. Un versement automatique peut régler les prérequis puis les suivants dans la même transaction. Les échéanciers et créances sont rechargés après les paiements et corrections ; un remboursement peut rétablir un blocage. Les erreurs `PAYMENT_ORDER_BLOCKED` affichent les frais concernés et leurs montants restant exigibles, y compris pendant une inscription. Le backend reste l’autorité pour chaque tentative.
