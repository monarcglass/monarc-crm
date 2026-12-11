// Creates the first director account. Run once: npm run create-director
import { createFirstDirector } from "@/modules/users/service";
import { db } from "@/lib/db";

async function main() {
  const { DIRECTOR_EMAIL, DIRECTOR_NAME, DIRECTOR_PASSWORD } = process.env;
  if (!DIRECTOR_EMAIL || !DIRECTOR_NAME || !DIRECTOR_PASSWORD) {
    throw new Error("Set DIRECTOR_EMAIL, DIRECTOR_NAME and DIRECTOR_PASSWORD first.");
  }
  const user = await createFirstDirector({
    email: DIRECTOR_EMAIL,
    name: DIRECTOR_NAME,
    password: DIRECTOR_PASSWORD,
  });
  console.log(`Director ${user.email} created. Log in and set up two-factor.`);
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
