import test from "node:test";
import assert from "node:assert/strict";
import {matchesVolunteerGroup} from "../shared/volunteer-filters.js";
const person=(university,...roleIds)=>({university,assignments:roleIds.map(roleId=>({roleId}))});
test("central filters use actual appointments and never university activity/relations roles",()=>{
  const campus=person("استنيا","internal-activities-lead","university-relations-member");
  const central=person("بيلجي","central-activities-member","central-relations-lead");
  assert.equal(matchesVolunteerGroup(campus,"central-activities"),false);
  assert.equal(matchesVolunteerGroup(campus,"central-relations"),false);
  assert.equal(matchesVolunteerGroup(central,"central-activities"),true);
  assert.equal(matchesVolunteerGroup(central,"central-relations"),true);
  assert.equal(matchesVolunteerGroup(central,"universities"),true);
  assert.equal(matchesVolunteerGroup(person("","central-activities-lead"),"universities"),false);
  assert.equal(matchesVolunteerGroup(person("استنيا"),"universities"),true);
  assert.equal(matchesVolunteerGroup(person("","women-sector-lead"),"administration"),true);
  assert.equal(matchesVolunteerGroup(person("","media-member"),"media"),true);
  assert.equal(matchesVolunteerGroup(person(""),"all"),true);
});
