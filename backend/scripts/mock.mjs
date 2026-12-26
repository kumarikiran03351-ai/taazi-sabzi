import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_inventory.sql','utf8'))
db.exec(readFileSync('drizzle/0001_orders.sql','utf8'))
db.exec(readFileSync('drizzle/0002_team.sql','utf8'))
db.exec(readFileSync('drizzle/0003_alerts.sql','utf8'))
db.exec(readFileSync('drizzle/0004_profiles.sql','utf8'))
db.exec(readFileSync('drizzle/0005_contact.sql','utf8'))
db.exec(readFileSync('drizzle/0006_preferences.sql','utf8'))
export const env={DB:{batch(statements){
 db.exec('BEGIN')
 try{
  const results=statements.map(statement=>statement.run())
  db.exec('COMMIT')
  return results
 }catch(error){db.exec('ROLLBACK');throw error}
},prepare(sql){
 const stmt=db.prepare(sql)
 return {all:()=>({results:stmt.all()}),first:()=>stmt.get(),bind:(...args)=>({first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})})}
}}}
