# Stage 1: Build React + TypeScript frontend
FROM node:22-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Build Spring Boot single JAR with embedded frontend
FROM eclipse-temurin:21-jdk-alpine AS backend-builder
WORKDIR /app
COPY pom.xml mvnw ./
COPY .mvn .mvn
RUN chmod +x mvnw
COPY src ./src
COPY --from=frontend-builder /app/src/main/resources/static ./src/main/resources/static
RUN ./mvnw -B package -DskipTests

# Stage 3: Minimal production runtime (optimized for Render 512MB+)
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S kanto && adduser -S kanto -G kanto
COPY --from=backend-builder /app/target/kanto-*.jar app.jar
USER kanto

ENV PORT=8080
ENV SPRING_PROFILES_ACTIVE=prod
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:${PORT}/api/health || exit 1

ENTRYPOINT ["sh", "-c", "exec java -XX:MaxRAMPercentage=70.0 -XX:+UseSerialGC -Djava.security.egd=file:/dev/./urandom -jar /app/app.jar"]
