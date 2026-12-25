FROM node:22-alpine
WORKDIR /app
COPY . .
RUN npm install --omit=dev --no-audit --no-fund && mkdir /datos && chown node:node /datos
ENV NODE_ENV=production DATOS=/datos DIRECCION=0.0.0.0 PUERTO=4100 TZ=Europe/Madrid
USER node
VOLUME /datos
EXPOSE 4100
HEALTHCHECK --interval=30s --start-period=10s CMD node -e "fetch('http://localhost:4100/api/salud').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "servidor/index.js"]
