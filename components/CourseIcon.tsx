const icons:Record<string,string>={heart:'🫀',lungs:'🫁',mother:'🤰',brain:'🧠',book:'📖',pill:'💊',apple:'🍎',monitor:'🩺',child:'👶',research:'🔬'};
export default function CourseIcon({icon='book'}:{icon?:string}){return <span className={`course-icon ci-${icon}`}>{icons[icon]||'📘'}</span>}
