"""Produce a fictional scholarship letter for an upload demonstration."""
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.pagesizes import A4
from pathlib import Path

folder = Path('output/pdf')
folder.mkdir(exist_ok=True, parents=True)
for name, filename in [('Serif','georgia'),('Text','arial'),('Bold','arialbd'),('Am','nyala')]:
    pdfmetrics.registerFont(TTFont(name,'C:/Windows/Fonts/'+filename+'.ttf'))
w,h=A4
doc=Canvas(str(folder/'NoticeLens-sample.pdf'),pagesize=A4)
doc.setTitle('NoticeLens sample - Undergraduate Scholarship 2027')
doc.setAuthor('NoticeLens')
green='#145844'
ink='#1F2B25'
muted='#4B5C52'
def label(x,y,txt,style='Text',size=12,color=ink,right=False):
    assert pdfmetrics.stringWidth(txt, style, size)<(x-40 if right else w-x-40),txt
    doc.setFillColor(HexColor(color))
    doc.setFont(style,size)
    (doc.drawRightString if right else doc.drawString)(x,h-y,txt)
def line(y,color='#D4DDD4',weight=0.8):
    doc.setStrokeColor(HexColor(color))
    doc.setLineWidth(weight)
    doc.line(48,h-y,w-48,h-y)
def section(y,index,heading):
    label(48,y,index,'Bold',10,green)
    label(82,y,heading,'Serif',18,green)

line(44,green,3)
label(48,76,'RIFT VALLEY SCHOLARS FOUNDATION','Bold',11,green)
label(w-48,76,'FICTIONAL SAMPLE','Bold',9,muted,True)
line(93)
label(48,149,'Undergraduate Scholarship 2027','Serif',28,ink)
label(48,183,'The foundation invites applications for one year of tuition support.','Text',13)
label(48,204,'This opportunity is open to students at Ethiopian universities.','Text',13)
section(262,'01','Who can apply')
label(82,293,'Applicants must be Ethiopian students enrolled in a full-time undergraduate program.')
label(82,315,'The minimum GPA is 3.5.')
line(346)
section(385,'02','What to prepare')
for n,txt in enumerate(['Submit an official academic transcript.', 'Include one recommendation letter from a lecturer.', 'A personal statement is optional.']):
    y=417+27*n
    doc.setFillColor(HexColor(green))
    doc.circle(87,h-y+4,2,fill=1,stroke=0)
    label(102,y,txt)
line(502)
section(541,'03','How to apply')
label(82,571,'Deliver your documents to the student affairs office on your campus.')
label(82,593,'Ask the office for a receipt and keep it with your records.')
doc.setFillColor(HexColor('#EEF3EA'))
doc.roundRect(48,h-692,w-96,66,7,fill=1,stroke=0)
label(66,652,'APPLICATION DEADLINE','Bold',9.5,green)
label(66,676,'The application deadline is 15 March 2027.','Serif',15,ink)
line(737)
label(48,761,'This fictional notice is for testing NoticeLens. It does not offer a real scholarship.','Text',10,muted)
label(48,782,'ይህ ለሙከራ የተዘጋጀ ምሳሌ ነው። እውነተኛ የትምህርት ዕድል አይደለም።','Am',12,muted)
label(w-48,782,'1 / 1','Text',10,muted,True)
doc.showPage()
doc.save()
