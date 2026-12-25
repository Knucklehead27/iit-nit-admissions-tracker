FROM node:22-bookworm-slim AS frontend
WORKDIR /src/ClientApp
COPY ClientApp/package*.json ./
# Render can reuse a cached COPY layer while a lockfile is being introduced.
# npm install remains deterministic when package-lock.json is present and also
# lets the image build recover if that cached layer does not contain the lockfile.
RUN npm install --no-audit --no-fund
COPY ClientApp/ ./
RUN npm run build
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY AdmissionsTracker.csproj ./
COPY Domain/ Domain/
COPY Application/ Application/
COPY Infrastructure/ Infrastructure/
RUN dotnet restore AdmissionsTracker.csproj
COPY Controllers/ Controllers/
COPY Tests/ Tests/
COPY Views/ Views/
COPY Program.cs ./
COPY appsettings*.json ./
COPY data/ data/
COPY --from=frontend /src/wwwroot/ wwwroot/
RUN dotnet publish AdmissionsTracker.csproj -c Release -o /app/publish --no-restore
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
USER root
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils tesseract-ocr tesseract-ocr-eng && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build --chown=app:app /app/publish/ ./
USER app
ENV ASPNETCORE_ENVIRONMENT=Production
ENV PORT=10000
EXPOSE 10000
ENTRYPOINT ["dotnet","AdmissionsTracker.dll"]
