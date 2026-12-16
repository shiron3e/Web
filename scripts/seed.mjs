import { scryptSync, randomBytes } from "crypto";
import { Pool } from "pg";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL не задан");
const pool = new Pool({ connectionString: url });

function hash(password, salt) {
  return scryptSync(password, salt, 64).toString("hex");
}

const USERS = [
  { login: "alina", name: "Алина", pass: "alina-1234" },
  { login: "boris", name: "Борис", pass: "boris-1234" },
  { login: "vera", name: "Вера", pass: "vera-1234" },
  { login: "denis", name: "Денис", pass: "denis-1234" },
];

const SAMPLE = [
  {
    title: "Реформы Петра I",
    subject: "История",
    body: `Реформы Петра I (1696–1725) носили государственный и принудительный характер.
Реформа власти была в изменении системы органов: Боярскую думу заменил Сенат (1711), а приказы — коллегии (1717).
Сенат стал высшим органом управления, он вёл дела и следил за сбором податей.
Духовная реформа 1721 года упразднила патриаршество и учредила Святейший Синод — церковь стала частью государственного аппарата.
Губернская реформа 1708 года разделила Россию на 8 губерний во главе с губернаторами, назначаемыми царём.
Сословная реформа: указ о единонаследии 1714 года уравнял вотчины и поместья, появился термин «недвижимое имущество».
В 1722 году вышел Табель о рангах, открывавший путь к дворянству по службе, а не по рождению.
Итоги: складывание абсолютной монархии, бюрократический аппарат, но страна осталась крепостнической.`,
  },
  {
    title: "Смутное время",
    subject: "История",
    body: `Смутное время (1598–1615) — период кризиса власти, голода и интервенции.
В 1598 году прервалась династия Рюриковичей, Земский собор избрал царём Бориса Годунова.
Голод 1601–1603 годов подорвал доверие к власти: похоронили до 300 тысяч человек.
В 1605 году Лжедмитрий I вошёл в Москву и правил 10 месяцев, опираясь на поляков и стрельцов.
В 1606–1610 годов правил Василий Шуйский, его свергли в 1610 году, началось «семибоярщина».
В 1611–1612 годы действовали Первое и Второе народное ополчения под предводительством Кузьмы Минина и Дмитрия Пожарского.
В 1612 году ополчение освободило Москву, а в 1613 году Земский собор избрал царём Михаила Романова.
Итоги: восстановление самодержавия, Соборное уложение 1649 года окончательно закрепостило крестьян.`,
  },
];

async function main() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const ids = {};
    for (const u of USERS) {
      const salt = randomBytes(16).toString("hex");
      const res = await client.query(
        `insert into users (login, name, pass_hash, pass_salt)
         values ($1, $2, $3, $4)
         on conflict (login) do update set name = excluded.name
         returning id`,
        [u.login, u.name, hash(u.pass, salt), salt],
      );
      ids[u.login] = res.rows[0].id;
    }

    const existing = await client.query(
      "select count(*)::int as n from notes where user_id = $1",
      [ids.alina],
    );
    if (existing.rows[0].n === 0) {
      for (const s of SAMPLE) {
        await client.query(
          "insert into notes (user_id, title, subject, body) values ($1, $2, $3, $4)",
          [ids.alina, s.title, s.subject, s.body],
        );
      }
    }

    await client.query("COMMIT");
    console.log("seed ok:", USERS.map((u) => `${u.login}/${u.pass}`).join(", "));
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
