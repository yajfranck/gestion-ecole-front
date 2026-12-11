# Informations élèves, tuteurs et rapports

Le champ **Santé** de la fiche élève est une zone multiligne facultative, limitée à 4 000 caractères. Il se retrouve à la création et à la modification, y compris dans le parcours d’inscription. Vider le champ d’un élève enregistré efface les notes ; modifier seulement son nom les conserve.

Les tuteurs peuvent renseigner téléphone, email, boîte postale et relation avec l’élève : Père, Mère, Oncle, Tante, Frère/sœur ou Autre. L’email sert à l’accès au compte existant et reste conservé lors de la réutilisation de ce compte. Téléphone, boîte postale et relation appartiennent au lien tuteur–élève. Le personnel disposant de `can_guardian_update` peut les modifier dans le dossier du tuteur sans changer les liens de ses autres enfants.

Le moyen de paiement **AUTRE** (`OTHER`) est ajouté au catalogue standard. Dans les encaissements simples, les versements groupés et les paiements d’inscription, une description devient obligatoire lorsqu’il est sélectionné. Elle est distincte de la référence et limitée à 500 caractères. Elle accompagne les paiements enregistrés, les reçus et leur historique. Les validations serveur restent applicables aux appels directs aux API.

Dans **Finance > Rapports élèves**, les utilisateurs disposant de `can_student_report_read`, `can_student_read` et `can_tuition_read` peuvent combiner les filtres classe, salle/groupe, élève, nom/matricule, type/motif de frais, frais précis, moyen, description/référence, période et état de règlement. Une ligne correspond à un élève et un frais ; les élèves sans frais sont également représentés. Les résultats sont paginés et les totaux portent sur toutes les pages, séparément par devise.

Les montants facturés et restant dus intègrent remises, exonérations et corrections. Le payé net intègre les remboursements. Les filtres appliqués aux versements déterminent la colonne **Paiements selon les filtres**, sans modifier la situation complète du frais. Un export CSV couvre l’ensemble filtré, avec une limite de 10 000 lignes ; les notes de santé et les coordonnées des tuteurs n’y figurent pas.

Migration backend : V25. Les contrats, permissions et exemples sont détaillés dans le `doc-api.md` du projet backend et dans son `swagger.yaml`.
