import test from 'node:test';
import assert from 'node:assert/strict';
import {canPreviewTeamPdf} from '../lib/team-access.ts';
import {ROLE_PERMISSIONS} from '../lib/roles.ts';
import {eligibility,creditedCompletedHours} from '../lib/course-navigator.ts';

function session(role){return {admin_users:{role,active:true,archived_at:null,must_change_password:false}}}

test('Team preview accepts active team roles and rejects blocked sessions',()=>{
 for(const role of ['member','co_leader','leader','primary_admin'])assert.equal(canPreviewTeamPdf(session(role)),true);
 assert.equal(canPreviewTeamPdf(session('student')),false);
 assert.equal(canPreviewTeamPdf(null),false);
 assert.equal(canPreviewTeamPdf({...session('member'),admin_users:{...session('member').admin_users,active:false}}),false);
 assert.equal(canPreviewTeamPdf({...session('leader'),admin_users:{...session('leader').admin_users,must_change_password:true}}),false);
});

test('member cannot manage another member content or review reports; leaders retain permissions',()=>{
 for(const permission of ['edit_resources','delete_resources','moderate_comments','manage_users'])assert.equal(ROLE_PERMISSIONS.member[permission],false);
 assert.equal(ROLE_PERMISSIONS.member.add_resources,true);
 for(const role of ['co_leader','leader'])assert.equal(ROLE_PERMISSIONS[role].edit_resources,true);
 assert.equal(ROLE_PERMISSIONS.co_leader.manage_users,false);
 assert.equal(ROLE_PERMISSIONS.leader.manage_users,true);
});

test('academic eligibility handles conjunction, alternatives and cautious compound rules',()=>{
 const course={id:'target',code:'1',name:'Test',credits:3,category:'department_required',requirement_text:null,rules_verified:true,cbc_course_id:null};
 const rel=[
  {course_id:'target',required_course_id:'a',relation:'prerequisite',requirement_group:'first',allow_concurrent:false},
  {course_id:'target',required_course_id:'b',relation:'prerequisite',requirement_group:'first',allow_concurrent:false},
  {course_id:'target',required_course_id:'c',relation:'prerequisite',requirement_group:'second',allow_concurrent:false}
 ];
 assert.equal(eligibility(course,rel,new Map([['a','completed']])), 'needs_prerequisite');
 assert.equal(eligibility(course,rel,new Map([['b','completed'],['c','completed']])), 'academically_eligible');
 assert.equal(eligibility({...course,rules_verified:false},rel,new Map([['a','completed']])), 'needs_prerequisite');
 assert.equal(eligibility({...course,rules_verified:false},rel,new Map([['b','completed'],['c','completed']])), 'eligible_with_review');
 assert.equal(eligibility({...course,rules_verified:false},[],new Map()), 'needs_review');
 assert.equal(eligibility(course,rel,new Map([['b','completed'],['c','completed'],['target','current']])), 'current');
});

test('degree-progress hours cap selectable categories and exclude remedial courses',()=>{
 const courses=[
  {id:'u1',code:'u1',name:'u1',credits:12,category:'university_other',requirement_text:null,rules_verified:true,cbc_course_id:null},
  {id:'u2',code:'u2',name:'u2',credits:6,category:'university_other',requirement_text:null,rules_verified:true,cbc_course_id:null},
  {id:'e1',code:'e1',name:'e1',credits:3,category:'department_elective',requirement_text:null,rules_verified:true,cbc_course_id:null},
  {id:'e2',code:'e2',name:'e2',credits:3,category:'department_elective',requirement_text:null,rules_verified:true,cbc_course_id:null},
  {id:'d1',code:'d1',name:'d1',credits:6,category:'department_required',requirement_text:null,rules_verified:true,cbc_course_id:null},
  {id:'r1',code:'r1',name:'r1',credits:3,category:'university_remedial',requirement_text:null,rules_verified:true,cbc_course_id:null}
 ];
 const state=new Map(courses.map(c=>[c.id,'completed']));
 assert.equal(creditedCompletedHours(courses,state),18); // 9 university optional + 3 department elective + 6 required
});
