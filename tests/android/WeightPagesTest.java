package app.pacenutrition.health;

import androidx.health.platform.client.proto.ResponseProto.ReadDataRangeResponse;
import androidx.health.connect.client.time.TimeRangeFilter;
import androidx.health.connect.client.impl.converters.time.TimeRangeFilterConverterKt;
import java.time.Instant;
import androidx.health.connect.client.impl.converters.response.ProtoToReadRecordsResponseKt;

// Standalone JVM regression test with the AndroidX 1.1.0 Android 13 converter.
// Uses synthetic protocol responses only. No Android device, service or APK required.
public final class WeightPagesTest {
    private static String converted(String token) throws Exception {
        var builder = ReadDataRangeResponse.newBuilder();
        if (token != null) builder.setPageToken(token);
        var wire = ReadDataRangeResponse.parseFrom(builder.build().toByteArray());
        return ProtoToReadRecordsResponseKt.toReadRecordsResponse(wire).getPageToken();
    }

    private static void check(boolean condition) {
        if (!condition) throw new AssertionError();
    }

    public static void main(String[] args) throws Exception {
        var until = Instant.parse("2026-01-01T00:00:00Z");
        var spec = TimeRangeFilterConverterKt.toProto(TimeRangeFilter.before(until));
        check(!spec.hasStartTimeEpochMs() && !spec.hasStartLocalDateTime());
        check(spec.getEndTimeEpochMs() == until.toEpochMilli());
        String absent = converted(null);
        check("".equals(absent)); // old loop tested only token != null
        for (String end : new String[]{absent, converted(""), "  ", null}) {
            WeightPages pages = new WeightPages();
            check(pages.token() == null);
            check(!pages.advance(end));
            check(pages.token() == null);
        }
        WeightPages pages = new WeightPages();
        int calls = 0;
        do {
            if (calls >= 3) throw new AssertionError("Read past last page");
            String expected = calls == 0 ? null : "next-" + calls;
            check(java.util.Objects.equals(expected, pages.token()));
            calls++;
        } while (pages.advance(converted(calls < 3 ? "next-" + calls : null)));
        check(calls == 3);
        WeightPages cycle = new WeightPages();
        cycle.advance(converted("one"));
        cycle.advance(converted("two"));
        try {
            cycle.advance(converted("one"));
            throw new AssertionError("Repeated token was accepted");
        } catch (WeightPages.RepeatedPageException expected) {
            System.out.println("PASS: AndroidX missing/empty, blank, null, three pages and cycle");
        }
    }
}
