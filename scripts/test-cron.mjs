// Checks the deterministic schedule parser and the cron validator.
// Run with: npm run test:cron
import assert from "node:assert/strict";
import { cronError, parseSchedulePhrase } from "../lib/server/cron.ts";

const cases = [
  ["every day at 6 am prepare a brief of the most important news in Buenos Aires", "0 6 * * *", "Prepare a brief of the most important news in Buenos Aires"],
  ["every weekday at 9 check the weather forecast", "0 9 * * 1-5", "Check the weather forecast"],
  ["every monday at 8:30 list this week's tech events", "30 8 * * 1", "List this week's tech events"],
  ["Every day at 6pm, summarize the markets", "0 18 * * *", "Summarize the markets"],
  ["summarize AI news every friday at 17:45", "45 17 * * 5", "Summarize AI news"],
  ["every monday and thursday at 7 pm find new papers on sleep", "0 19 * * 1,4", "Find new papers on sleep"],
  ["daily at noon check the top story on Hacker News", "0 12 * * *", "Check the top story on Hacker News"],
  ["every morning write a short news brief", "0 8 * * *", "Write a short news brief"],
  ["every evening at 7 look up tomorrow's weather", "0 19 * * *", "Look up tomorrow's weather"],
  ["every weekend at 10 am suggest a recipe", "0 10 * * 0,6", "Suggest a recipe"],
  ["every hour check if example.com is up", "0 * * * *", "Check if example.com is up"],
  ["every 15 minutes check the bitcoin price", "*/15 * * * *", "Check the bitcoin price"],
  ["every day at 12 am report the date", "0 0 * * *", "Report the date"],
  ["monday to friday at 7:15 list my priorities", "15 7 * * 1-5", "List my priorities"],
  // Spanish
  ["todos los días a las 6 am prepara un resumen de las noticias de Buenos Aires", "0 6 * * *", "Prepara un resumen de las noticias de Buenos Aires"],
  ["todos los miércoles a las 9 busca novedades de inteligencia artificial", "0 9 * * 3", "Busca novedades de inteligencia artificial"],
  ["de lunes a viernes a las 8:30 revisa el clima", "30 8 * * 1-5", "Revisa el clima"],
  ["cada semana los viernes a las 16 resume las noticias de tecnología", "0 16 * * 5", "Resume las noticias de tecnología"],
  ["todos los dias a las 7 de la tarde busca el pronóstico de mañana", "0 19 * * *", "Busca el pronóstico de mañana"],
  ["los lunes y jueves a las 10 hs revisa los precios", "0 10 * * 1,4", "Revisa los precios"],
  ["todas las mañanas escribe un resumen de noticias", "0 8 * * *", "Escribe un resumen de noticias"],
  ["cada 30 minutos revisa el precio del dólar", "*/30 * * * *", "Revisa el precio del dólar"],
  ["cada hora verifica si hay novedades", "0 * * * *", "Verifica si hay novedades"],
  ["los fines de semana al mediodía sugiere una receta", "0 12 * * 0,6", "Sugiere una receta"],
  ["cada sábado a la 1 pm resume la semana", "0 13 * * 6", "Resume la semana"],
  ["entre semana a las 18:45 resume mis pendientes", "45 18 * * 1-5", "Resume mis pendientes"],
  // Portuguese
  ["todos os dias às 7 resuma as notícias", "0 7 * * *", "Resuma as notícias"],
  ["toda segunda-feira às 8:30 liste os eventos", "30 8 * * 1", "Liste os eventos"],
  ["de segunda a sexta às 18h revise os preços", "0 18 * * 1-5", "Revise os preços"],
  ["a cada 30 minutos verifique o dólar", "*/30 * * * *", "Verifique o dólar"],
  ["às segundas e quintas às 10 busque artigos", "0 10 * * 1,4", "Busque artigos"],
  ["todos os dias às 7 da noite veja a previsão", "0 19 * * *", "Veja a previsão"],
  // French
  ["tous les jours à 7h résume les nouvelles", "0 7 * * *", "Résume les nouvelles"],
  ["chaque lundi à 8h30 liste les événements", "30 8 * * 1", "Liste les événements"],
  ["du lundi au vendredi à 18 heures vérifie la météo", "0 18 * * 1-5", "Vérifie la météo"],
  ["toutes les 15 minutes vérifie le prix", "*/15 * * * *", "Vérifie le prix"],
  ["le week-end à midi propose une recette", "0 12 * * 0,6", "Propose une recette"],
  ["tous les jours à 7 heures du soir écris un résumé", "0 19 * * *", "Écris un résumé"],
  // German
  ["jeden Tag um 7 Uhr fasse die Nachrichten zusammen", "0 7 * * *", "Fasse die Nachrichten zusammen"],
  ["montags und donnerstags um 10 suche neue Artikel", "0 10 * * 1,4", "Suche neue Artikel"],
  ["von Montag bis Freitag um 8:30 prüfe das Wetter", "30 8 * * 1-5", "Prüfe das Wetter"],
  ["alle 2 Stunden prüfe die Preise", "0 */2 * * *", "Prüfe die Preise"],
  ["jeden Tag um 7 Uhr abends schreibe einen Bericht", "0 19 * * *", "Schreibe einen Bericht"],
];
for (const [text, cron, prompt] of cases) {
  const got = parseSchedulePhrase(text);
  assert.ok(got, `not parsed: ${text}`);
  assert.equal(got.cron, cron, text);
  assert.equal(got.prompt, prompt, text);
  assert.ok(got.title.length > 0);
  console.log(`ok  ${cron.padEnd(14)} <- ${text}`);
}

for (const text of ["tell me a joke", "cuéntame un chiste", "conte uma piada", "raconte une blague", "erzähl einen Witz", "tous les jours à 7h", "todos los días a las 6 am", "busca el dia de la independencia", "every day at 25 do something", "every day at 6 am", "every day at 13 pm do it"]) {
  assert.equal(parseSchedulePhrase(text), null, `should not parse: ${text}`);
  console.log(`ok  rejected       <- ${text}`);
}

for (const good of ["0 6 * * *", "*/15 * * * *", "30 8 * * 1-5", "0 9 1 * *", "0 9 * * MON"]) assert.equal(cronError(good), null, good);
for (const bad of ["", "0 6 * *", "0 6 * * * *", "61 6 * * *", "0 25 * * *", "a b c d e", "0 6 * * 9", "0 0 31 2 *"])
  assert.ok(cronError(bad), `should be invalid: ${bad}`);
console.log("ok  cron validation");
