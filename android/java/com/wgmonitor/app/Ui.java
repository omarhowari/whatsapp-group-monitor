package com.wgmonitor.app;

import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class Ui {
  private Ui() {}

  public static final int BG = 0xFFD3D3D3;
  public static final int SURFACE = 0xFFF7F7F5;
  public static final int WHITE = 0xFFFFFFFF;
  public static final int BORDER = 0xFFE3E3DE;
  public static final int BORDER_INPUT = 0xFFD9D9D4;
  public static final int EMERALD = 0xFF0E6B53;
  public static final int EMERALD_DEEP = 0xFF0B3C31;
  public static final int EMERALD_MID = 0xFF0D5946;
  public static final int EMERALD_SOFT = 0xFFE3EFEA;
  public static final int MINT = 0xFFDCE5DE;
  public static final int GOLD_SOFT = 0xFFF3EAD6;
  public static final int GOLD_TEXT = 0xFF8A6A2A;
  public static final int TEXT = 0xFF141816;
  public static final int TEXT_SOFT = 0xFF3C423F;
  public static final int MUTED = 0xFF6C726E;
  public static final int HINT = 0xFF9A9F9B;
  public static final int DANGER = 0xFFB3261E;
  public static final int DANGER_SOFT = 0xFFFBE9E7;
  public static final int DANGER_BORDER = 0xFFF2C9C4;

  public static int dp(Context ctx, float value) {
    return Math.round(value * ctx.getResources().getDisplayMetrics().density);
  }

  public static GradientDrawable rounded(Context ctx, float radiusDp, int fillColor, int strokeColor, float strokeDp) {
    GradientDrawable d = new GradientDrawable();
    d.setShape(GradientDrawable.RECTANGLE);
    d.setColor(fillColor);
    d.setCornerRadius(dp(ctx, radiusDp));
    if (strokeColor != 0) d.setStroke(Math.max(1, dp(ctx, strokeDp)), strokeColor);
    return d;
  }

  public static GradientDrawable gradient(Context ctx, float radiusDp, int startColor, int endColor) {
    GradientDrawable d = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] { startColor, endColor });
    d.setShape(GradientDrawable.RECTANGLE);
    d.setCornerRadius(dp(ctx, radiusDp));
    return d;
  }

  public static TextView text(Context ctx, CharSequence s, float sizeSp, int color, boolean bold) {
    TextView tv = new TextView(ctx);
    tv.setText(s);
    tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp);
    tv.setTextColor(color);
    if (bold) tv.setTypeface(Typeface.DEFAULT_BOLD);
    tv.setLineSpacing(dp(ctx, 2), 1f);
    return tv;
  }

  public static LinearLayout.LayoutParams match() {
    return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
  }

  public static LinearLayout.LayoutParams wrap() {
    return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
  }

  public static LinearLayout.LayoutParams top(Context ctx, LinearLayout.LayoutParams p, float topDp) {
    p.topMargin = dp(ctx, topDp);
    return p;
  }

  public static LinearLayout card(Context ctx) {
    LinearLayout ll = new LinearLayout(ctx);
    ll.setOrientation(LinearLayout.VERTICAL);
    ll.setBackground(rounded(ctx, 22, WHITE, BORDER, 1));
    int p = dp(ctx, 16);
    ll.setPadding(p, p, p, p);
    return ll;
  }

  public static EditText input(Context ctx, String hint) {
    EditText et = new EditText(ctx);
    et.setHint(hint);
    et.setHintTextColor(HINT);
    et.setTextColor(TEXT);
    et.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
    et.setBackground(rounded(ctx, 14, WHITE, BORDER_INPUT, 1));
    et.setPadding(dp(ctx, 12), dp(ctx, 10), dp(ctx, 12), dp(ctx, 10));
    return et;
  }

  private static Button baseButton(Context ctx, String label, int fill, int stroke, int fg) {
    Button b = new Button(ctx);
    b.setText(label);
    b.setAllCaps(false);
    b.setTextColor(fg);
    b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
    b.setTypeface(Typeface.DEFAULT_BOLD);
    b.setBackground(rounded(ctx, 16, fill, stroke, 1));
    b.setMinHeight(0);
    b.setMinimumHeight(0);
    b.setMinWidth(0);
    b.setMinimumWidth(0);
    b.setPadding(dp(ctx, 16), dp(ctx, 11), dp(ctx, 16), dp(ctx, 11));
    b.setStateListAnimator(null);
    return b;
  }

  public static Button primaryButton(Context ctx, String label) {
    return baseButton(ctx, label, EMERALD, 0, WHITE);
  }

  public static Button ghostButton(Context ctx, String label) {
    return baseButton(ctx, label, WHITE, BORDER_INPUT, EMERALD);
  }

  public static Button dangerButton(Context ctx, String label) {
    return baseButton(ctx, label, DANGER_SOFT, DANGER_BORDER, DANGER);
  }

  public static TextView pill(Context ctx, String s, int bg, int fg) {
    TextView tv = text(ctx, s, 11.5f, fg, true);
    tv.setBackground(rounded(ctx, 50, bg, 0, 0));
    tv.setPadding(dp(ctx, 10), dp(ctx, 4), dp(ctx, 10), dp(ctx, 4));
    return tv;
  }

  public static View divider(Context ctx, int color) {
    View v = new View(ctx);
    v.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(ctx, 1))));
    v.setBackgroundColor(color);
    return v;
  }

  public static View spacer(Context ctx, float heightDp) {
    View v = new View(ctx);
    v.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(ctx, heightDp)));
    return v;
  }
}
