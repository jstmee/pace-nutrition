package app.pacenutrition.health;

import java.util.HashSet;
import java.util.Set;

/** One cursor per date range. Never send an empty continuation back to Health Connect. */
final class WeightPages {
    private final Set<String> seen = new HashSet<>();
    private String token;

    String token() {
        return token;
    }

    boolean advance(String next) {
        // On Android 13 the absent protobuf field is "", on Android 14+ it can be null.
        if (next == null || next.trim().isEmpty()) {
            token = null;
            return false;
        }
        if (!seen.add(next)) throw new RepeatedPageException();
        token = next;
        return true;
    }

    static final class RepeatedPageException extends IllegalStateException {}
}
