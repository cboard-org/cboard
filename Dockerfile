# Stage 1 - the build process
FROM node:26.14.0 AS build-deps
WORKDIR /usr/src/app
COPY package.json package-lock.json .npmrc ./
RUN HUSKY=0 npm ci
COPY . ./
ARG REACT_APP_VERSION
ENV REACT_APP_VERSION=$REACT_APP_VERSION
ARG REACT_APP_AZURE_APPINSIGHTS_CONNECTION_STRING
ENV REACT_APP_AZURE_APPINSIGHTS_CONNECTION_STRING=$REACT_APP_AZURE_APPINSIGHTS_CONNECTION_STRING
ARG REACT_APP_AZURE_INST_KEY
ENV REACT_APP_AZURE_INST_KEY=$REACT_APP_AZURE_INST_KEY
RUN NODE_OPTIONS="--max-old-space-size=7168" npm run build

# Stage 2 - the production environment
FROM nginx:stable-alpine
COPY ./rootfs/ /
COPY --from=build-deps /usr/src/app/build /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
