import PageShell from "@/components/PageShell/PageShell";
import HighwayScene from "@/components/Scene/HighwayScene";
import { useData } from "@/context/DataContext";
import { pillGradient } from "@/utils/pillColor";
import styles from "./SkillsPage.module.scss";


export default function SkillsPage() {
  const { info } = useData();

  // Running index across all categories so every pill keeps a distinct hue.
  let pillIndex = 0;

  return (
    <PageShell scene={<HighwayScene />} sceneKey="highway" theme="skills" scrim="edge">
      <div className={`container ${styles.stage}`}>
        <h1 className={styles.heading}>Skills</h1>
        <div className={styles.panel}>
          {info.skills.map((group) => (
            <section key={group.category} className={styles.group}>
              <h2 className={styles.groupTitle}>{group.category}</h2>
              <div className={styles.pills}>
                {group.items.map((skill) => {
                  // Every pill gets its own gradient; the helper picks colours so white text stays
                  // readable on all of them (see utils/pillColor.ts).
                  const { a, b } = pillGradient(pillIndex++);
                  return (
                    <span
                      key={skill.name}
                      className={styles.pill}
                      style={{
                        ["--pill-a" as string]: a,
                        ["--pill-b" as string]: b,
                      }}
                    >
                      {skill.name}
                    </span>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </PageShell>
  );
}
