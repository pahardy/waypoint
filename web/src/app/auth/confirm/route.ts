import type { EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** The magic link lands here: exchange its token for a session cookie,
 * then go on to `next`, or back to /sign-in if the link is no good. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const target = request.nextUrl.clone();
  target.search = "";

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      target.pathname = params.get("next") ?? "/dashboard";
      return NextResponse.redirect(target);
    }
  }
  target.pathname = "/sign-in";
  target.searchParams.set("error", "link");
  return NextResponse.redirect(target);
}
