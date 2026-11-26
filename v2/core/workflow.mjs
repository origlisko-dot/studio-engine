export const tasks = Object.freeze([
  {
    "id": "brief",
    "role": "director",
    "deps": []
  },
  {
    "id": "research",
    "role": "research",
    "deps": [
      "brief"
    ]
  },
  {
    "id": "directions",
    "role": "art",
    "deps": [
      "research"
    ]
  },
  {
    "id": "design-approval",
    "role": "human",
    "deps": [
      "directions"
    ]
  },
  {
    "id": "ux",
    "role": "ux",
    "deps": [
      "design-approval"
    ]
  },
  {
    "id": "assets",
    "role": "3d",
    "deps": [
      "design-approval"
    ]
  },
  {
    "id": "motion",
    "role": "motion",
    "deps": [
      "ux",
      "assets"
    ]
  },
  {
    "id": "frontend",
    "role": "frontend",
    "deps": [
      "motion"
    ]
  },
  {
    "id": "backend",
    "role": "backend",
    "deps": [
      "ux"
    ]
  },
  {
    "id": "qa",
    "role": "qa",
    "deps": [
      "frontend",
      "backend"
    ]
  },
  {
    "id": "release-approval",
    "role": "human",
    "deps": [
      "qa"
    ]
  }
].map(t=>Object.freeze({...t,deps:Object.freeze(t.deps)})));
export function createProject(name){if(typeof name!=="string"||!name.trim()||name.length>120)throw Error("Invalid project name");return {version:1,name:name.trim(),tasks:Object.fromEntries(tasks.map(t=>[t.id,{status:"pending",evidence:""}])),history:[]}}
export function ready(project){return tasks.filter(t=>project.tasks[t.id].status==="pending"&&t.deps.every(d=>project.tasks[d].status==="done")).map(t=>t.id)}
export function advance(project,event){const t=tasks.find(t=>t.id===event.id);if(!t)throw Error("Unknown task");if(event.role!==t.role)throw Error("Wrong role");if(!ready(project).includes(t.id))throw Error("Task blocked or completed");if(typeof event.evidence!=="string"||!event.evidence.trim()||event.evidence.length>8000)throw Error("Evidence required");if(t.role==="human"&&event.approved!==true)throw Error("Explicit approval required");const evidence=event.evidence.trim();return {...project,tasks:{...project.tasks,[t.id]:{status:"done",evidence}},history:[...project.history,{id:t.id,role:t.role,evidence}]}}
