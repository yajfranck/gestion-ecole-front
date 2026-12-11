export interface StudentReportFilter {
  schoolClassId?:string;classroomId?:string;studentId?:string;feeTypeId?:string;feeId?:string;paymentMethodCode?:string;
  paymentReason?:string;search?:string;paymentStatus?:string;from?:string;to?:string;page?:number;size?:number;
}
export interface StudentReportRow {
  studentId:string;studentNumber:string;firstName:string;lastName:string;className:string|null;classroomName:string|null;
  enrollmentStatus:string|null;chargeId:string|null;feeId:string|null;feeName:string|null;feeTypeName:string|null;currency:string|null;
  amount:number;paid:number;remaining:number;currentlyDue:number;filteredPaid:number;paymentStatus:string;overdue:boolean;
}
export interface StudentReportTotal {currency:string;amount:number;paid:number;remaining:number;currentlyDue:number;filteredPaid:number}
export interface StudentReportPage {content:StudentReportRow[];page:number;size:number;totalElements:number;totalStudents:number;totals:StudentReportTotal[]}
