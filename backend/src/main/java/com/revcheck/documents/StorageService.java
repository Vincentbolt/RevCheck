package com.revcheck.documents;

import com.revcheck.common.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

/**
 * Document blob storage. type=local keeps files under revcheck.storage.local-dir (default ./data/documents);
 * type=s3 uses the S3-compatible client (Amazon S3 / MinIO) configured with revcheck.storage.* properties.
 */
public interface StorageService {
    String store(byte[] bytes, String filename, String contentType);
    byte[] read(String key);
    void delete(String key);

    @Service
    @org.springframework.boot.autoconfigure.condition.ConditionalOnProperty(name = "revcheck.storage.type", havingValue = "local", matchIfMissing = true)
    class LocalStorage implements StorageService {
        private final Path root;

        public LocalStorage(@Value("${revcheck.storage.local-dir:./data/documents}") String dir) {
            this.root = Paths.get(dir).toAbsolutePath().normalize();
            try { Files.createDirectories(root); } catch (IOException e) { throw new IllegalStateException("Cannot create storage directory " + root, e); }
        }

        @Override
        public String store(byte[] bytes, String filename, String contentType) {
            String key = UUID.randomUUID() + "-" + sanitize(filename);
            try {
                Path target = root.resolve(key).normalize();
                if (!target.startsWith(root)) throw ApiException.badRequest("Invalid file name.");
                Files.write(target, bytes);
                return key;
            } catch (IOException e) {
                throw new IllegalStateException("Could not store document", e);
            }
        }

        @Override
        public byte[] read(String key) {
            try {
                Path p = root.resolve(key).normalize();
                if (!p.startsWith(root) || !Files.exists(p)) throw ApiException.notFound("Document file");
                return Files.readAllBytes(p);
            } catch (IOException e) {
                throw new IllegalStateException("Could not read document", e);
            }
        }

        @Override
        public void delete(String key) {
            Path target = root.resolve(key).normalize();
            if (!target.startsWith(root) || target.equals(root)) throw ApiException.badRequest("Invalid storage key.");
            try { Files.deleteIfExists(target); } catch (IOException ignored) {}
        }

        static String sanitize(String name) { return name == null ? "file" : name.replaceAll("[^A-Za-z0-9._-]", "_"); }
    }
}
