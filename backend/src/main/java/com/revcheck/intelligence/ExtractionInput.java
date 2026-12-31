package com.revcheck.intelligence;

import java.util.List;

/** What a provider receives for one document: extracted text (page-separated) and/or rasterised page images. */
public record ExtractionInput(String filename, String contentType, String textContent, List<byte[]> pageImages, String categoryHint) {
    public boolean hasImages() { return pageImages != null && !pageImages.isEmpty(); }
    public boolean hasText() { return textContent != null && !textContent.isBlank(); }
}
