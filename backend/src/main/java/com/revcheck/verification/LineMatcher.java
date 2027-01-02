package com.revcheck.verification;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

/**
 * Deterministic-first line-item matching between quotation lines and received PO lines.
 * 1) exact identifiers (product id, part number, customer part number)
 * 2) normalized exact description
 * 3) token/bigram similarity above a threshold (ambiguous matches are returned with low confidence for human review)
 */
public final class LineMatcher {
    public record Match<L, R>(L left, R right, BigDecimal confidence, String method) {}

    public record Candidate(String key, String partNumber, String customerPartNumber, String description) {}
    private record Scored(int q, int r, BigDecimal score, String method) {}

    private static final BigDecimal EXACT = new BigDecimal("1.00");
    private static final BigDecimal FUZZY_THRESHOLD = new BigDecimal("0.62");
    /** Identical descriptions rank just below identifier matches so a product id or part number always wins a tie. */
    private static final BigDecimal DESCRIPTION_EXACT = new BigDecimal("0.99");
    private static final BigDecimal AMBIGUOUS = new BigDecimal("0.40");

    private LineMatcher() {}

    /** Matches each PO candidate to at most one quotation candidate (greedy, best-score first). */
    public static <L, R> List<Match<L, R>> match(List<Map.Entry<Candidate, L>> quoted, List<Map.Entry<Candidate, R>> received) {
        List<Scored> all = new ArrayList<>();
        for (int i = 0; i < quoted.size(); i++) {
            for (int j = 0; j < received.size(); j++) {
                Scored s = score(quoted.get(i).getKey(), received.get(j).getKey(), i, j);
                if (s != null) all.add(s);
            }
        }
        all.sort(Comparator.comparing(Scored::score).reversed());
        Set<Integer> usedQ = new HashSet<>(), usedR = new HashSet<>();
        List<Match<L, R>> out = new ArrayList<>();
        for (Scored s : all) {
            if (usedQ.contains(s.q()) || usedR.contains(s.r())) continue;
            usedQ.add(s.q()); usedR.add(s.r());
            out.add(new Match<>(quoted.get(s.q()).getValue(), received.get(s.r()).getValue(), s.score(), s.method()));
        }
        return out;
    }

    private static Scored score(Candidate q, Candidate r, int qi, int ri) {
        if (q.key() != null && q.key().equals(r.key())) return new Scored(qi, ri, EXACT, "PRODUCT_ID");
        if (eq(q.partNumber(), r.partNumber())) return new Scored(qi, ri, EXACT, "PART_NUMBER");
        if (eq(q.partNumber(), r.customerPartNumber()) || eq(q.customerPartNumber(), r.partNumber()) || eq(q.customerPartNumber(), r.customerPartNumber())) {
            return new Scored(qi, ri, EXACT, "CUSTOMER_PART_NUMBER");
        }
        if (eq(norm(q.description()), norm(r.description()))) return new Scored(qi, ri, DESCRIPTION_EXACT, "DESCRIPTION");
        BigDecimal sim = similarity(q.description(), r.description());
        if (sim.compareTo(FUZZY_THRESHOLD) >= 0) return new Scored(qi, ri, sim.setScale(2, RoundingMode.HALF_UP), "FUZZY_DESCRIPTION");
        if (sim.compareTo(AMBIGUOUS) >= 0) return new Scored(qi, ri, sim.setScale(2, RoundingMode.HALF_UP), "AMBIGUOUS");
        return null;
    }

    /** Jaccard over word bigrams plus a token-overlap term; robust to abbreviations and re-ordering. */
    public static BigDecimal similarity(String a, String b) {
        String na = norm(a), nb = norm(b);
        if (na.isEmpty() || nb.isEmpty()) return BigDecimal.ZERO;
        if (na.equals(nb)) return BigDecimal.ONE;
        Set<String> ba = bigrams(na), bb = bigrams(nb);
        Set<String> union = new HashSet<>(ba); union.addAll(bb);
        Set<String> inter = new HashSet<>(ba); inter.retainAll(bb);
        double bigram = union.isEmpty() ? 0 : (double) inter.size() / union.size();
        Set<String> ta = new HashSet<>(Arrays.asList(na.split("\\s+"))), tb = new HashSet<>(Arrays.asList(nb.split("\\s+")));
        Set<String> tu = new HashSet<>(ta); tu.addAll(tb);
        ta.retainAll(tb);
        double token = tu.isEmpty() ? 0 : (double) ta.size() / tu.size();
        return BigDecimal.valueOf(0.6 * bigram + 0.4 * token).setScale(4, RoundingMode.HALF_UP);
    }

    private static Set<String> bigrams(String s) {
        Set<String> out = new HashSet<>();
        String[] w = s.split("\\s+");
        for (int i = 0; i < w.length - 1; i++) out.add(w[i] + " " + w[i + 1]);
        for (String x : w) for (int i = 0; i < x.length() - 1; i++) out.add(x.substring(i, i + 2));
        return out;
    }

    public static String norm(String s) {
        if (s == null) return "";
        return s.toLowerCase().replaceAll("[^a-z0-9]+", " ").replaceAll("\\s+", " ").trim();
    }

    private static boolean eq(String a, String b) { return a != null && b != null && !a.isBlank() && a.trim().equalsIgnoreCase(b.trim()); }

    /** Normalizes measurement units so PCS/EA/PCS/NOS/PIECE compare equal, and handles KG/GM, M/MM pairs by prefix. */
    public static String normalizeUnit(String u) {
        if (u == null) return "";
        String s = u.trim().toUpperCase(java.util.Locale.ROOT);
        return switch (s) {
            case "PCS", "PC", "EA", "NOS", "PIECE", "PIECES", "UNIT", "UNITS", "NO", "NR" -> "PCS";
            case "KG", "KGS", "KILOGRAM", "KILOGRAMS" -> "KG";
            case "GM", "G", "GRAM", "GRAMS", "GMS" -> "GM";
            case "KM", "KILOMETER", "KILOMETERS", "KILOMETRE", "KILOMETRES" -> "KM";
            case "MTR", "M", "METER", "METERS", "METRE", "METRES" -> "M";
            case "MM" -> "MM";
            case "LTR", "L", "LITRE", "LITRES", "LITER", "LITERS" -> "L";
            case "SET", "SETS" -> "SET";
            case "BOX", "BOXES" -> "BOX";
            default -> s;
        };
    }

    /** Number of received units per quoted unit. Never infer a pack size. */
    public static BigDecimal unitRatio(String quoted, String received) {
        String a = normalizeUnit(quoted), b = normalizeUnit(received);
        if (a.isEmpty() || b.isEmpty()) return null;
        if (a.equals(b)) return BigDecimal.ONE;
        Map<String, Integer> scale = Map.of("KM", 3, "M", 0, "MM", -3);
        if (scale.containsKey(a) && scale.containsKey(b))
            return BigDecimal.ONE.scaleByPowerOfTen(scale.get(a) - scale.get(b));
        if (a.equals("KG") && b.equals("GM")) return new BigDecimal("1000");
        if (a.equals("GM") && b.equals("KG")) return new BigDecimal("0.001");
        return null;
    }

    public static boolean sameUnitFamily(String a, String b) {
        return unitRatio(a, b) != null;
    }
}
