FROM node:22-alpine

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install

COPY src ./src
RUN mkdir -p data

EXPOSE 8000
CMD ["npm", "start"]
