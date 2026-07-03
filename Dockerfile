FROM node:22-alpine

WORKDIR /app
COPY package.json ./
COPY server.mjs ./
COPY sample_data ./sample_data

ENV HOST=0.0.0.0
ENV PORT=7860

EXPOSE 7860
CMD ["node", "server.mjs"]
