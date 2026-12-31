package com.revcheck.documents;

import io.minio.GetObjectArgs;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.util.UUID;

/** S3-compatible storage (Amazon S3 or MinIO). Enabled with revcheck.storage.type=s3. Not exercised in the sandbox test run. */
@Service
@ConditionalOnProperty(name = "revcheck.storage.type", havingValue = "s3")
public class S3Storage implements StorageService {
    private final MinioClient client;
    private final String bucket;

    public S3Storage(@Value("${revcheck.storage.endpoint}") String endpoint, @Value("${revcheck.storage.access-key}") String accessKey,
                     @Value("${revcheck.storage.secret-key}") String secretKey, @Value("${revcheck.storage.bucket:revcheck}") String bucket,
                     @Value("${S3_REGION:}") String region) {
        var builder = MinioClient.builder().endpoint(endpoint).credentials(accessKey, secretKey);
        if (!region.isBlank()) builder.region(region);
        this.client = builder.build();
        this.bucket = bucket;
    }

    @Override
    public String store(byte[] bytes, String filename, String contentType) {
        String key = UUID.randomUUID() + "-" + StorageService.LocalStorage.sanitize(filename);
        try (var in = new ByteArrayInputStream(bytes)) {
            client.putObject(PutObjectArgs.builder().bucket(bucket).object(key).stream(in, bytes.length, -1).contentType(contentType).build());
            return key;
        } catch (Exception e) {
            throw new IllegalStateException("S3 upload failed: " + e.getMessage(), e);
        }
    }

    @Override
    public byte[] read(String key) {
        try (var in = client.getObject(GetObjectArgs.builder().bucket(bucket).object(key).build())) {
            return in.readAllBytes();
        } catch (Exception e) {
            throw com.revcheck.common.exception.ApiException.notFound("Document file");
        }
    }

    @Override
    public void delete(String key) {
        try { client.removeObject(RemoveObjectArgs.builder().bucket(bucket).object(key).build()); } catch (Exception ignored) {}
    }
}
