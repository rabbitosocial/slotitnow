import { NextRequest, NextResponse } from "next/server";

const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyDkg2sgh5tS2kWw_rP5Hx4JOu6w0t9Ed3M";
const IDENTITY_TOOLKIT = "https://identitytoolkit.googleapis.com/v1";

export async function POST(req: NextRequest) {
  const { email, password, displayName } = await req.json();

  if (!email || !password) {
    return NextResponse.json({ message: "Email and password required" }, { status: 400 });
  }

  try {
    // Create user via Firebase Identity Toolkit
    const createRes = await fetch(
      `${IDENTITY_TOOLKIT}/accounts:signUp?key=${FIREBASE_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          displayName: displayName || "",
          returnSecureToken: true,
        }),
      }
    );
    const createData = await createRes.json();

    if (!createRes.ok) {
      const errMsg = createData.error?.message || "Failed to create account";
      return NextResponse.json({ message: errMsg }, { status: createRes.status });
    }

    // Update display name if provided
    if (displayName && createData.idToken) {
      await fetch(
        `${IDENTITY_TOOLKIT}/accounts:update?key=${FIREBASE_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idToken: createData.idToken,
            displayName,
          }),
        }
      );
    }

    return NextResponse.json({
      idToken: createData.idToken,
      refreshToken: createData.refreshToken,
      localId: createData.localId,
      email: createData.email,
      displayName: displayName || "",
    });
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}
