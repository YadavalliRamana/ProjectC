package com.wearshop.product;

import java.util.List;

public final class Sizes {
    private Sizes() {}
    public static final List<String> ALL = List.of("XS", "S", "M", "L", "XL", "XXL");

    public static String norm(String s) {
        if (s == null) return null;
        String n = s.trim().toUpperCase();
        return ALL.contains(n) ? n : null;
    }
}
