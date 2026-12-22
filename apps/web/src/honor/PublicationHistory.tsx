import { Pagination } from "../components/Pagination";
import { academicYearLabel, HonorPublication } from "./types";

type PublicationHistoryProps = {
  publications: HonorPublication[];
  loading: boolean;
  query: string;
  format: string;
  from: string;
  to: string;
  page: number;
  total: number;
  onQuery: (value: string) => void;
  onFormat: (value: string) => void;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
  onPage: (page: number) => void;
  onDownload: (row: HonorPublication) => void;
};

export function PublicationHistory({
  publications,
  loading: historyLoading,
  query: historyQuery,
  format: historyFormat,
  from: historyFrom,
  to: historyTo,
  page: historyPage,
  total: historyTotal,
  onQuery: setHistoryQuery,
  onFormat: setHistoryFormat,
  onFrom: setHistoryFrom,
  onTo: setHistoryTo,
  onPage: setHistoryPage,
  onDownload: downloadPublication,
}: PublicationHistoryProps) {
  return (
    <section className="card">
      <h2>L&#7883;ch s&#7917; ph&#225;t h&#224;nh</h2>
      <div className="honor-studio-controls">
        <label className="field">
          T&#236;m MSSV ho&#7863;c h&#7885; t&#234;n
          <input
            value={historyQuery}
            onChange={(e) => {
              setHistoryPage(1);
              setHistoryQuery(e.target.value);
            }}
          />
        </label>
        <label className="field">
          &#272;&#7883;nh d&#7841;ng
          <select
            value={historyFormat}
            onChange={(e) => {
              setHistoryPage(1);
              setHistoryFormat(e.target.value);
            }}
          >
            <option value="">T&#7845;t c&#7843;</option>
            <option>PDF</option>
            <option>PNG</option>
            <option>JPG</option>
          </select>
        </label>
        <label className="field">
          T&#7915; ng&#224;y
          <input
            type="date"
            value={historyFrom}
            onChange={(e) => {
              setHistoryPage(1);
              setHistoryFrom(e.target.value);
            }}
          />
        </label>
        <label className="field">
          &#272;&#7871;n ng&#224;y
          <input
            type="date"
            value={historyTo}
            onChange={(e) => {
              setHistoryPage(1);
              setHistoryTo(e.target.value);
            }}
          />
        </label>
      </div>
      {historyLoading ? (
        <p className="sub">&#272;ang t&#7843;i l&#7883;ch s&#7917;...</p>
      ) : publications.length === 0 ? (
        <p className="sub">
          Ch&#432;a c&#243; s&#7843;n ph&#7849;m ph&#249; h&#7907;p.
        </p>
      ) : (
        <>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Th&#7901;i gian</th>
                  <th>M&#7851;u</th>
                  <th>Sinh vi&#234;n</th>
                  <th>Danh hi&#7879;u</th>
                  <th>N&#259;m h&#7885;c</th>
                  <th>S&#7889; l&#432;&#7907;ng</th>
                  <th>&#272;&#7883;nh d&#7841;ng</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {publications.map((p) => (
                  <tr key={p.id}>
                    <td>{new Date(p.createdAt).toLocaleString("vi-VN")}</td>
                    <td>{p.templateName}</td>
                    <td>
                      {p.students
                        .slice(0, 3)
                        .map((student) => student.fullName)
                        .join(", ")}
                      {p.studentCount > 3 && <span>&#8230;</span>}
                    </td>
                    <td>{p.awardTitle}</td>
                    <td>{academicYearLabel(p.academicYear)}</td>
                    <td>{p.studentCount}</td>
                    <td>{p.outputFormat}</td>
                    <td>
                      <button
                        className="btn"
                        onClick={() => downloadPublication(p)}
                      >
                        T&#7843;i l&#7841;i
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={historyPage}
            total={historyTotal}
            limit={20}
            onPage={setHistoryPage}
          />
        </>
      )}
    </section>
  );
}
