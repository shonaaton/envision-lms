// Runs once, on the very first start of the envision-mongo container (empty
// data volume), via the official image's /docker-entrypoint-initdb.d hook.
// Creates the least-privilege user the app connects as: read/write on the LMS
// database only, no admin rights. The root user is created by the image itself
// from MONGO_INITDB_ROOT_USERNAME / MONGO_INITDB_ROOT_PASSWORD.
const dbName = process.env.MONGO_APP_DB || "envision_chess";
const password = process.env.MONGO_APP_PASSWORD;
if (!password) throw new Error("MONGO_APP_PASSWORD is not set");

const target = db.getSiblingDB(dbName);
if (!target.getUser("lms")) {
  target.createUser({
    user: "lms",
    pwd: password,
    roles: [{ role: "readWrite", db: dbName }],
  });
  print(`Created user lms with readWrite on ${dbName}`);
}
