import NextAuth from "next-auth"
import GoogleProvider from "next-auth/providers/google"

export default NextAuth({
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "dummy-dev-client-id",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "dummy-dev-client-secret",
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET || "super-secret-key-change-in-production",
})
