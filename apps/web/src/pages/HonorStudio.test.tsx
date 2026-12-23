import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks=vi.hoisted(()=>({api:vi.fn(),apiBlobUrl:vi.fn(),download:vi.fn(),fetchBlobUrl:vi.fn(),loadHonorImage:vi.fn(),renderHonorCanvas:vi.fn(),getHonorCanvasSize:vi.fn(()=>({width:2400,height:3000})),canvasToBlob:vi.fn(),downloadBlob:vi.fn()}));
vi.mock('../api',async(importOriginal)=>({...await importOriginal<typeof import('../api')>(),...mocks}));
vi.mock('../honor/canvas-renderer',()=>mocks);

const config={font:{family:'OpenSans'},colors:{primary:'#153f70',text:'#202020',accent:'#c99a32'},fields:{fullName:{x:.1,y:.3,w:.8,h:.1,fontSize:6,align:'center',color:'#202020'},awardTitle:{x:.1,y:.1,w:.8,h:.1,fontSize:5,align:'center',color:'#c99a32'}},signature:{enabled:false}};
const template={id:'template-1',name:'Mẫu tuyên dương',type:'CERTIFICATE',layout:'PORTRAIT_4_5',status:'ACTIVE',hasBackground:false,config};
const title={id:'title-1',code:'SV5T',name:'Sinh viên 5 tốt',academicYearId:'year-1',academicYearName:'2025-2026'};
const approvedApp={id:'app-1',titleId:'title-1',titleCode:'SV5T',titleName:'Sinh viên 5 tốt',academicYearName:'2025-2026',mssv:'23211TT3834',fullName:'Sinh viên kiểm thử',className:'CNTT22A',facultyUnitId:'faculty-1',facultyName:'Khoa CNTT',status:'APPROVED',honorHighlight:'Thành tích nổi bật',hasPortrait:true};
const approvedAppPage2={...approvedApp,id:'app-101',mssv:'23211TT9999',fullName:'Sinh viên trang hai'};
const {HonorStudio}=await import('./HonorStudio');
const renderStudio=()=>render(<MemoryRouter><HonorStudio/></MemoryRouter>);

describe('HonorStudio',()=>{
  beforeEach(()=>{
    vi.clearAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(()=>null as never);
    mocks.api.mockImplementation(async(method:string,path:string,body:any)=>{
      if(method==='POST'&&path==='/admin/honor-templates')return{...template,...body,id:'created-template',hasBackground:false};
      if(path.startsWith('/admin/honor-templates'))return{items:[template,{...template,id:'draft-template',name:'Draft template',status:'DRAFT'}],total:2,page:1,limit:100};
      if(path==='/admin/honors')return[title];
      if(path.startsWith('/admin/honors/applications')){
        if(path.includes('page=2'))return{items:[approvedAppPage2],total:101,page:2,limit:100};
        if(path.includes('q=9999'))return{items:[approvedAppPage2],total:1,page:1,limit:100};
        return{items:[approvedApp],total:101,page:1,limit:100};
      }
      if(path.startsWith('/honor-publications'))return{items:[],total:0,page:1,limit:100};
      if(path.startsWith('/honor-student-profiles/')&&method==='GET')return{mssv:'23211TT3834',className:'CNTT22A',hasPhoto:true};
      return undefined;
    });
    mocks.fetchBlobUrl.mockRejectedValue(new Error('no photo'));
    mocks.loadHonorImage.mockResolvedValue({});
    mocks.renderHonorCanvas.mockResolvedValue(undefined);
  });

  it('uses the shared template manager, selects a title, and supports pagination/search beyond 100 approved students',async()=>{
    renderStudio();
    await waitFor(()=>expect(screen.getAllByRole('combobox')[0].querySelectorAll('option').length).toBeGreaterThan(1));
    expect(screen.getByRole('option',{name:/Draft template/})).toBeDisabled();
    expect(document.querySelector('a[href="/tuyen-duong/mau-vinh-danh"]')).not.toBeInTheDocument();

    // Chon danh hieu
    const titleSelect=screen.getAllByRole('combobox')[1];
    await waitFor(()=>expect(titleSelect.querySelectorAll('option').length).toBeGreaterThan(1));
    fireEvent.change(titleSelect,{target:{value:'title-1'}});

    await waitFor(()=>expect(screen.getByText(/23211TT3834/)).toBeInTheDocument());
    expect(screen.getByText(/Tìm thấy 101 hồ sơ đã đạt/)).toBeInTheDocument();

    // Sang trang 2 de chon nguoi thu 101
    fireEvent.click(screen.getByRole('button',{name:'Trang sau'}));
    await waitFor(()=>expect(screen.getByText(/23211TT9999/)).toBeInTheDocument());

    const templateFetches=()=>mocks.api.mock.calls.filter(([,path])=>path==='/admin/honor-templates?page=1&limit=100').length;
    const before=templateFetches();
    window.dispatchEvent(new Event('focus'));
    await waitFor(()=>expect(templateFetches()).toBeGreaterThan(before));
  });

  it('opens the PDF preview in a separate browser tab using applicationId',async()=>{
    const viewer={opener:window,document:{title:'',body:{textContent:''}},location:{replace:vi.fn()},close:vi.fn()};
    const open=vi.spyOn(window,'open').mockReturnValue(viewer as unknown as Window);
    mocks.apiBlobUrl.mockResolvedValue('blob:honor-preview');
    renderStudio();

    const titleSelect=screen.getAllByRole('combobox')[1];
    await waitFor(()=>expect(titleSelect.querySelectorAll('option').length).toBeGreaterThan(1));
    fireEvent.change(titleSelect,{target:{value:'title-1'}});

    const row=await screen.findByText(/23211TT3834/);
    fireEvent.click(row.closest('label')!.querySelector('input[type="checkbox"]')!);
    fireEvent.click(screen.getByRole('button',{name:'Xem PDF'}));
    await waitFor(()=>expect(viewer.location.replace).toHaveBeenCalledWith('blob:honor-preview'));
    expect(open).toHaveBeenCalledWith('about:blank','_blank');
    expect(mocks.apiBlobUrl).toHaveBeenCalledWith(
      'POST',
      '/honor-publications/preview',
      expect.objectContaining({
        templateId:'template-1',
        format:'PDF',
        students:[{applicationId:'app-1',achievementContent:'Thành tích nổi bật'}],
      }),
    );
    open.mockRestore();
  });
});

