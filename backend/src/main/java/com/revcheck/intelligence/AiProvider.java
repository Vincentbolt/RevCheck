package com.revcheck.intelligence;

/** Pluggable AI extraction provider. Implementations must return data conforming to ExtractedDocument. */
public interface AiProvider {
    String id();
    String model();
    boolean available();
    ExtractedDocument extract(ExtractionInput input) throws Exception;

    record Usage(int tokensIn, int tokensOut, long durationMs) {}
}
