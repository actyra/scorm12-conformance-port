/*************************************************************************
**
** Filename:  About.js
**
** File Description:
**    Abstract versioning info for all Test Suite about pages.
**
** Author: ADLI Project
**
** Company Name: Concurrent Technologies Corporation
**
** Module/Package Name:  none
** Module/Package Description: none
**
** Design Issues:
**
** Implementation Issues:
** Known Problems:
** Side Effects:
**
** References: ADL SCORM
**
**************************************************************************
**
** Advanced Distributed Learning Co-Laboratory (ADL Co-Lab) grants you
** ("Licensee") a non-exclusive, royalty free, license to use, modify and
** redistribute this software in source and binary code form, provided that
** i) this copyright notice and license appear on all copies of the software;
** and ii) Licensee does not utilize the software in a manner which is
** disparaging to ADL Co-Lab.
**
** This software is provided "AS IS," without a warranty of any kind.  ALL
** EXPRESS OR IMPLIED CONDITIONS, REPRESENTATIONS AND WARRANTIES, INCLUDING
** ANY IMPLIED WARRANTY OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE
** OR NON-INFRINGEMENT, ARE HEREBY EXCLUDED.  ADL Co-Lab AND ITS LICENSORS
** SHALL NOT BE LIABLE FOR ANY DAMAGES SUFFERED BY LICENSEE AS A RESULT OF
** USING, MODIFYING OR DISTRIBUTING THE SOFTWARE OR ITS DERIVATIVES.  IN NO
** EVENT WILL ADL Co-Lab OR ITS LICENSORS BE LIABLE FOR ANY LOST REVENUE,
** PROFIT OR DATA, OR FOR DIRECT, INDIRECT, SPECIAL, CONSEQUENTIAL,
** INCIDENTAL OR PUNITIVE DAMAGES, HOWEVER CAUSED AND REGARDLESS OF THE
** THEORY OF LIABILITY, ARISING OUT OF THE USE OF OR INABILITY TO USE
** SOFTWARE, EVEN IF ADL Co-Lab HAS BEEN ADVISED OF THE POSSIBILITY OF SUCH
** DAMAGES.
**
**************************************************************************
**
** Date Changed   Author      Reason for Changes
** ------------   ----------  --------------------------------------------
**
** 10/03/2001     Jeff Falls  New dot release issued for the following
**                            Perfect Tracker tickets: 1217, 1218, 1222 and
**                            1232 - 1235.
**
** 11/07/2001     S. Thropp   Changed the version and scormVersion to reflect
**
** 11/07/2001     S. Thropp   Changed the version to beta 2
**
** 01/25/2002     Jeff Falls  Changed the version to 1.2 final
**
** 04/03/2002     Jeff Falls  Changed the version to 1.2.1
**
** 05/10/2002     Jeff Falls  PT#2010 - Changed the version to 1.2.2
**
** 05/03/2004     L. Morealli Changed TS Version to 1.2.7
**
*************************************************************************/

//global variables
var isAuditorVersion = false;
var version = "Version 1.2.7";
var scormVersion = "Version 1.2";

/*******************************************************************************
**
** Function: displayVersion()
** Inputs:  None
** Return:  None
**
** Description:
**    Write the version number to the html page.
**
*******************************************************************************/
function displayVersion()
{
   document.write(version);
}

/*******************************************************************************
**
** Function: displayScormVersion()
** Inputs:  None
** Return:  None
**
** Description:
**    Write the SCORM version number to the html page.
**
*******************************************************************************/
function displayScormVersion()
{
   document.write(scormVersion);
}

/*******************************************************************************
**
** Function: displayTestsuiteVersion()
** Inputs:  None
** Return:  None
**
** Description:
**    Write the test type (Auditor/Self Test) to the html page.
**
*******************************************************************************/
function displayTestsuiteVersion()
{
   if ( isAuditorVersion )
   {
      document.write(version + " (Auditor Test)");
   }
   else
   {
      document.write(version + " (Self Test)");
   }
}