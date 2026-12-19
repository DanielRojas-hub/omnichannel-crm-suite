# La copia diaria de las dos bases (#64): `infra/backup-db.sh`, con `pg_dump` y
# rclone. La corre el cron `db-backup` en Railway (`.railway/railway.ts`) y el
# perfil `backup` del compose en local.
#
# Las dos imágenes van ancladas por digest, como la de Chatwoot en Railway: lo
# que vuelca las bases no debería cambiar solo entre dos copias.
#
#   · pg_dump 18, y no el 16 de las bases: `pg_dump` se niega a volcar un
#     servidor más nuevo que él, y el Postgres gestionado de Railway puede
#     cambiar de versión sin avisar. Vuelca de la 16 a la 18.
#   · rclone, de su imagen oficial: un binario estático. Habla S3 con el bucket
#     de Railway y con el S3 local, y sabe listar y borrar para podar.
#
# El contexto es la raíz del repo, como el de Chatwoot; `.dockerignore` deja
# fuera `vendor/`, `apps/` y lo demás que no hace falta.
FROM rclone/rclone:1.75.1@sha256:45401ad7410db1d67ffdb58e19059ad20b0d8e0285a60e38bbec55cc1019c7a5 AS rclone

FROM postgres:18-alpine@sha256:77f585114c32fbca283dc835b0596f4e52b51b4c6662d7810b2f4084f60a1873

COPY --from=rclone /usr/local/bin/rclone /usr/local/bin/rclone
# --chmod: que el script sea ejecutable no dependa del modo con que lo guardó git.
COPY --chmod=0755 infra/backup-db.sh /usr/local/bin/backup-db.sh

# Sin root: solo lee las bases por red y escribe en /tmp.
USER postgres

ENTRYPOINT ["/usr/local/bin/backup-db.sh"]
