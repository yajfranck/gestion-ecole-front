// Comme tenant-config/backoffice : un checkout, puis échanges par stash/unstash.
// Checkout sur built-in : le contrôleur fournit Git et l'accès au dépôt.
// Agent node22 : Node.js 22 (>= 22.12), npm et Chrome/Chromium ; Git inutile.
// Agent docker : Docker, tar, gzip et client SSH/SCP ; Git et Node inutiles.
// Job Multibranch Pipeline ; déploiement sur toutes les branches, hors pull requests.
// Credentials Jenkins : frontend-deploy-ssh (clé SSH),
// frontend-known-hosts (fichier known_hosts vérifié).
// Le serveur reçoit une archive .tar.gz ; aucun conteneur n'est démarré.
// Le serveur ne conserve que les KEEP_ARCHIVES dernières archives : la purge est
// faite par le pipeline, car buildDiscarder ne nettoie que Jenkins, pas la cible.
// Le compte de déploiement doit donc pouvoir supprimer dans DEPLOY_PATH.
pipeline {
    agent none

    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
        timestamps()
        timeout(time: 30, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '10'))
    }

    parameters {
        string(name: 'CHECKOUT_AGENT', defaultValue: 'built-in', description: 'Nœud disposant de Git pour le checkout ; contrôleur par défaut.')
        string(name: 'DEPLOY_HOST', defaultValue: '77.216.209.118', trim: true, description: 'Nom DNS ou IPv4 du serveur Linux.')
        string(name: 'DEPLOY_PATH', defaultValue: '/opt/gestion-ecole/images/frontend', trim: true, description: 'Répertoire serveur dans lequel déposer l’image Docker compressée.')
    }

    environment {
        CI = 'true'
        NG_CLI_ANALYTICS = 'false'
        IMAGE_NAME = 'gestion-ecole-front'
        // Nombre d'archives conservées sur le serveur de déploiement, indépendant
        // des builds gardés par buildDiscarder : seul l'espace disque de la cible compte.
        KEEP_ARCHIVES = '2'
    }

    stages {
        stage('checkout') {
            agent { label "${params.CHECKOUT_AGENT ?: 'built-in'}" }
            steps {
                deleteDir()
                script {
                    def sources = checkout scm
                    if (!sources.GIT_COMMIT) {
                        error('Le checkout doit fournir le commit Git construit.')
                    }
                    if (!fileExists('package-lock.json') || !fileExists('Dockerfile')) {
                        error('package-lock.json et Dockerfile sont requis.')
                    }
                    def version = "${sources.GIT_COMMIT.take(12)}-${env.BUILD_NUMBER}"
                    env.RELEASE_IMAGE = "${env.IMAGE_NAME}:${version}"
                    env.IMAGE_ARCHIVE = "${env.IMAGE_NAME}-${version}.tar"
                }
                // Chaque agent a son workspace : seules les sources utiles sont transportées.
                stash name: 'sources-front', includes: 'Dockerfile,package.json,package-lock.json,angular.json,karma.ci.conf.cjs,tsconfig*.json,.postcssrc.json,src/**,public/**'
            }
            post {
                always {
                    deleteDir()
                }
            }
        }

        stage('build') {
            agent { label 'node22' }
            steps {
                deleteDir()
                unstash 'sources-front'
                sh '''
                    node -e 'const [major, minor] = process.versions.node.split(".").map(Number); if (major !== 22 || minor < 12) { throw new Error("Node.js 22 >= 22.12 requis"); }'
                '''
                sh 'npm ci --no-audit --no-fund'
                sh 'npm run build -- --configuration production'
                script {
                    if (!fileExists('dist/gestion_ecole_front/browser/index.html')) {
                        error('Le build Angular n’a pas produit browser/index.html.')
                    }
                }
                stash name: 'front', includes: 'Dockerfile,dist/gestion_ecole_front/browser/**'
            }
            post {
                always {
                    deleteDir()
                }
            }
        }

        stage('test') {
            agent { label 'node22' }
            steps {
                deleteDir()
                unstash 'sources-front'
                // Une nouvelle allocation peut viser un autre workspace ou un autre agent.
                sh 'npm ci --no-audit --no-fund'
                // Configuration CI : Chrome sans sandbox et délais adaptés à l'agent Jenkins.
                sh 'npm test -- --karma-config=karma.ci.conf.cjs --watch=false --browsers=ChromeHeadlessNoSandbox --code-coverage'
            }
            post {
                always {
                    archiveArtifacts artifacts: 'coverage/**', allowEmptyArchive: true
                    deleteDir()
                }
            }
        }

        stage('deploy') {
            agent { label 'docker' }
            when {
                beforeAgent true
                not { changeRequest() }
            }
            steps {
                deleteDir()
                unstash 'front'
                script {
                    // Les anciens builds peuvent encore fournir des paramètres vides.
                    def deployHost = params.DEPLOY_HOST?.trim() ?: '77.216.209.118'
                    def deployPath = params.DEPLOY_PATH?.trim() ?: '/opt/gestion-ecole/images'
                    if (!(deployHost ==~ /[a-zA-Z0-9][a-zA-Z0-9.-]*/)) {
                        error('DEPLOY_HOST invalide : fournir un nom DNS ou une IPv4 sans protocole ni port.')
                    }
                    if (!(deployPath ==~ /\/[a-zA-Z0-9_\/.\-]+/) || deployPath.contains('..')) {
                        error('DEPLOY_PATH invalide : fournir un chemin absolu sans espace ni ..')
                    }
                    // Une valeur vide, non entière ou nulle donnerait « tail -n +1 », donc la
                    // suppression de toutes les archives, y compris celle de ce build.
                    // Au moins une archive doit survivre à la purge.
                    if (!(env.KEEP_ARCHIVES ==~ /[0-9]+/) || (env.KEEP_ARCHIVES as Integer) < 1) {
                        error("KEEP_ARCHIVES doit être un entier supérieur ou égal à 1 ; valeur lue : ${env.KEEP_ARCHIVES}")
                    }
                    env.FRONTEND_DEPLOY_HOST = deployHost
                    env.FRONTEND_DEPLOY_PATH = deployPath
                    echo "Destination de déploiement : ${deployHost}:${deployPath}"
                }
                // Le contexte contient uniquement le Dockerfile et le build Angular.
                sh 'docker build --pull -t "$RELEASE_IMAGE" .'
                withCredentials([
                    sshUserPrivateKey(credentialsId: 'frontend-deploy-ssh', keyFileVariable: 'SSH_KEY', usernameVariable: 'SSH_USER'),
                    file(credentialsId: 'frontend-known-hosts', variable: 'SSH_KNOWN_HOSTS')
                ]) {
                    withEnv(["DEPLOY_HOST=${env.FRONTEND_DEPLOY_HOST}", "DEPLOY_PATH=${env.FRONTEND_DEPLOY_PATH}"]) {
                        sh '''
                            set +x
                            set -eu
                            docker save --output "$IMAGE_ARCHIVE" "$RELEASE_IMAGE"
                            gzip -f "$IMAGE_ARCHIVE"
                            ssh_run() {
                                ssh -i "$SSH_KEY" -o BatchMode=yes -o IdentitiesOnly=yes \
                                    -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$SSH_KNOWN_HOSTS" \
                                    -o ConnectTimeout=15 "$SSH_USER@$DEPLOY_HOST" "$@"
                            }
                            ssh_run "mkdir -p '$DEPLOY_PATH'"
                            scp -i "$SSH_KEY" -o BatchMode=yes -o IdentitiesOnly=yes \
                                -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$SSH_KNOWN_HOSTS" \
                                -o ConnectTimeout=15 "${IMAGE_ARCHIVE}.gz" \
                                "$SSH_USER@$DEPLOY_HOST:$DEPLOY_PATH/${IMAGE_ARCHIVE}.gz.part"
                            # Rendre l'archive disponible uniquement après le transfert complet.
                            ssh_run "mv '$DEPLOY_PATH/${IMAGE_ARCHIVE}.gz.part' '$DEPLOY_PATH/${IMAGE_ARCHIVE}.gz'"

                            # Purge après publication : une archive n'est supprimée qu'une fois la
                            # nouvelle disponible, donc un transfert échoué ne retire jamais rien.
                            # Tri par date de dépôt, car le sha de commit n'est pas chronologique ;
                            # l'archive de ce build est la plus récente et reste donc conservée.
                            # Le motif ne prend que « .tar.gz » : les transferts en cours, suffixés
                            # « .part », et les autres fichiers du répertoire sont hors de portée.
                            # Les noms viennent de ce pipeline (nom d'image, sha hexadécimal, numéro
                            # de build) : sans espace ni retour à la ligne, le découpage est sûr ici.
                            stale_archives=$(ssh_run "ls -1t '$DEPLOY_PATH/$IMAGE_NAME'-*.tar.gz 2>/dev/null | tail -n +$((KEEP_ARCHIVES + 1))")
                            if [ -z "$stale_archives" ]; then
                                echo "Purge : au plus $KEEP_ARCHIVES archives sur $DEPLOY_HOST, rien à supprimer."
                            else
                                echo "Purge des archives excédentaires sur $DEPLOY_HOST :"
                                printf '%s\n' "$stale_archives"
                                quoted_archives=""
                                for stale_archive in $stale_archives; do
                                    quoted_archives="$quoted_archives '$stale_archive'"
                                done
                                ssh_run "rm -f --$quoted_archives"
                            fi

                            # Un transfert interrompu laisse un « .part » orphelin. Au-delà d'un
                            # jour, aucun transfert en cours ne peut être concerné.
                            ssh_run "find '$DEPLOY_PATH' -maxdepth 1 -type f -name '*.tar.gz.part' -mtime +1 -delete"
                        '''
                    }
                }
            }
            post {
                always {
                    script {
                        if (env.RELEASE_IMAGE) {
                            sh 'docker image rm "$RELEASE_IMAGE" >/dev/null 2>&1 || true'
                        }
                    }
                    deleteDir()
                }
            }
        }
    }
}
