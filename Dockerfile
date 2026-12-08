# Stage 1: Build React + TypeScript frontend
FROM node:22-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Build Spring Boot single JAR with embedded frontend
FROM eclipse-temurin:21-jdk-jammy AS backend-builder
WORKDIR /app
COPY pom.xml mvnw ./
COPY .mvn .mvn
RUN chmod +x mvnw
COPY src ./src
COPY --from=frontend-builder /app/src/main/resources/static ./src/main/resources/static
RUN ./mvnw -B package -DskipTests

# Stage 3: Production runtime (glibc + full CA certs + IPv4 preferred for Render/Supabase)
FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
RUN groupadd -r kanto && useradd -r -g kanto kanto
COPY --from=backend-builder /app/target/kanto-*.jar app.jar
USER kanto

ENV PORT=8080
ENV SPRING_PROFILES_ACTIVE=prod
EXPOSE 8080

ENTRYPOINT ["sh", "-c", "exec java -Djava.net.preferIPv4Stack=true -Djdk.tls.client.protocols=TLSv1.2 -XX:MaxRAMPercentage=70.0 -XX:+UseSerialGC -Djava.security.egd=file:/dev/./urandom -jar /app/app.jar"]
