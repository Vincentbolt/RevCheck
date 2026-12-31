FROM node:24-alpine AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN VITE_PRIVATE_DEMO=true VITE_API_BASE_URL=/api npm run build

FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY backend/pom.xml .
COPY backend/src ./src
COPY --from=web /web/dist ./src/main/resources/static/
RUN mvn -B -q -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd -r -u 1001 revcheck
COPY --from=build /build/target/revcheck-backend.jar app.jar
USER revcheck
EXPOSE 10000
ENTRYPOINT ["sh","-c","export PRIVATE_DEMO=true SPRING_PROFILES_ACTIVE=prod APP_BASE_URL=\"${RENDER_EXTERNAL_URL:?Missing public URL}\" CORS_ALLOWED_ORIGINS=\"$RENDER_EXTERNAL_URL\"; exec java -XX:MaxRAMPercentage=55 -XX:TieredStopAtLevel=1 -XX:ActiveProcessorCount=1 -jar /app/app.jar"]
